import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativePackageRuntime} from '../src/packages/native-package-runtime.mjs';
import {createNativePackageBindings} from '../src/packages/native-package-bindings.mjs';
import {createPackagePreparation} from '../src/packages/package-preparation.mjs';
import {createPackageDocumentReviewScreen} from '../src/packages/package-document-review-screen.mjs';
import {createPackageDeliveryScreen} from '../src/packages/package-delivery-screen.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
import {packageDeliveryFixture, deliveryStates, deliveryOwner, deliveryInput} from './helpers/package-delivery-fixture.mjs';

function setup(options = {}) {
  const f = packageDeliveryFixture(options), uuid = {v4: () => deliveryStates.review.package.requestId};
  const runtime = createNativePackageRuntime({...f, uuid});
  const model = createPackagePreparation({userId: deliveryOwner, package: deliveryStates.review.package,
    session: runtime.createSession({userId: deliveryOwner, isCurrent: () => f.flags.current})});
  let delivered;
  const ui = packageDetailsHost(model, {userId: deliveryOwner, formRuntime: options.formRuntime || {supports: () => true}, onDelivered: value => {delivered = value;}},
    props => createNativePackageBindings({...props, ...f, uuid, RepresentationWorkspace: 'RepresentationWorkspace', ListingWorkspace: 'ListingWorkspace'}).Workspace);
  const find = name => ui.nodes.find(row => row.type?.name === name);
  return {...f, ui, model, runtime, find, delivered: () => delivered};
}
async function openReview(f) {
  await f.model.load(); f.model.toggle('agreement:' + deliveryInput.agreementIds[0]); await f.model.review();
  await f.model.continue(f.find('PackagePreparationScreen').props.onContinue); f.ui.render();
  const element = f.find('PackageDocumentReviewScreen');
  const child = packageDetailsHost(element.props.model, element.props, createPackageDocumentReviewScreen); await child.flush();
  await child.button('Open PDF 1').props.onPress(); child.render();
  await child.button('Continue to signature details').props.onPress(); f.ui.render(); return child;
}

test('actual bound preparation -> PDF viewer -> confirmation -> SDK Send finishes one saved package', async () => {
  const f = setup(), review = await openReview(f), element = f.find('PackageDeliveryScreen'); assert.ok(element);
  const child = packageDetailsHost(element.props.model, element.props, createPackageDeliveryScreen); await child.flush();
  const consent = child.nodes.find(row => row.props.accessibilityRole === 'checkbox'); assert.equal(consent.props.accessibilityState.checked, false);
  consent.props.onPress(); child.render(); await child.button('Send to these signers').props.onPress(); child.render();
  assert.equal(element.props.model.getSnapshot().phase, 'sent'); await child.button('Done').props.onPress();
  assert.equal(f.delivered().deliveryConfirmed, true); assert.equal(f.delivered().packageId, deliveryInput.packageId);
  assert.equal(f.requests.filter(row => row.action === 'send_native_document_package').length, 1); assert.ok(f.views.includes('preview'));
  assert.deepEqual(f.storageCalls, []); child.unmount(); review.unmount(); f.ui.unmount();
});

test('Back opens a fresh document review with no carried viewed state and keeps the same parent', async () => {
  const f = setup(), oldReview = await openReview(f), element = f.find('PackageDeliveryScreen'); await element.props.model.load();
  element.props.onBack(); f.ui.render(); const fresh = f.find('PackageDocumentReviewScreen'); assert.ok(fresh);
  assert.notEqual(fresh.props.model, oldReview.model); assert.deepEqual(fresh.props.model.getSnapshot().viewed, []);
  assert.equal(fresh.props.model.getSnapshot().canContinue, false); assert.equal(f.model.isCurrent(), true);
  assert.equal(f.requests.filter(row => row.action === 'send_native_document_package').length, 0); oldReview.unmount(); f.ui.unmount();
});

test('runtime can restore only saved status from a package UUID and disposal closes its scope', async () => {
  const f = setup(); f.flags.attempt = 'saved';
  const session = f.runtime.createSession({userId: deliveryOwner, isCurrent: () => true});
  const model = session.createDelivery({packageId: deliveryInput.packageId}); await model.load();
  assert.equal(model.getSnapshot().phase, 'sent'); assert.equal(model.getSnapshot().review, null);
  session.dispose(); assert.equal(model.isCurrent(), false); assert.equal(await model.send(), false); f.ui.unmount();
});

test('bound uncertain Send routes to saved-attempt Check and Close without a repeated POST', async () => {
  const f = setup(), review = await openReview(f), element = f.find('PackageDeliveryScreen'); f.flags.sendFails = true;
  const child = packageDetailsHost(element.props.model, element.props, createPackageDeliveryScreen); await child.flush();
  child.nodes.find(row => row.props.accessibilityRole === 'checkbox').props.onPress(); child.render();
  await child.button('Send to these signers').props.onPress(); child.render();
  assert.equal(child.button('Send to these signers'), undefined); assert.equal(child.button('Back to document review'), undefined);
  await child.button('Check saved signing attempt').props.onPress(); child.render();
  assert.equal(element.props.model.getSnapshot().phase, 'creation_unconfirmed');
  assert.equal(f.requests.filter(row => row.action === 'send_native_document_package').length, 1);
  child.button('Close').props.onPress(); assert.equal(f.ui.closed(), 1); assert.equal(element.props.model.isCurrent(), false);
  child.unmount(); review.unmount(); f.ui.unmount();
});

async function openSavedReview(f) {
  const oldReview = await openReview(f), original = f.find('PackageDeliveryScreen');
  await original.props.model.load(); original.props.model.setConfirmed(true);
  f.flags.sendFails = true; f.flags.sendFailureAttempt = 'draft';
  await original.props.model.send(); await original.props.model.checkStatus();
  assert.equal(original.props.model.getSnapshot().phase, 'draft');
  await original.props.model.reviewSaved(original.props.onReviewSaved); f.ui.render();
  const element = f.find('PackageDocumentReviewScreen'); assert.ok(element);
  assert.equal(await element.props.model.load(), true); assert.deepEqual(element.props.model.getSnapshot().viewed, []);
  return {oldReview, element};
}

test('bound saved draft reopens tracked PDFs and sends the same ID after new confirmation', async () => {
  const f = setup({recovery: true}); f.flags.attempt = 'empty';
  const {oldReview, element} = await openSavedReview(f);
  assert.equal(element.props.model.getSnapshot().review.nativePackageRecoveryVersion, 1);
  await element.props.model.open(0); await element.props.model.continue(element.props.onContinue); f.ui.render();
  const confirm = f.find('PackageDeliveryScreen'); await confirm.props.model.load();
  assert.equal(confirm.props.model.getSnapshot().phase, 'confirm_recovery'); assert.equal(confirm.props.model.getSnapshot().confirmed, false);
  confirm.props.model.setConfirmed(true); assert.equal(await confirm.props.model.send(), true);
  assert.equal(confirm.props.model.getSnapshot().attempt.documentId, 'doc-1');
  assert.equal(f.requests.filter(row => row.action === 'recover_native_document_package').length, 1);
  assert.equal(f.requests.filter(row => row.action === 'send_native_document_package').length, 1);
  assert.deepEqual(f.storageCalls, []); oldReview.unmount(); f.ui.unmount();
});

test('Back from saved-request confirmation clears viewed state; Back from its PDFs returns saved status', async () => {
  const f = setup({recovery: true}); f.flags.attempt = 'empty';
  const {oldReview, element} = await openSavedReview(f);
  await element.props.model.open(0); await element.props.model.continue(element.props.onContinue); f.ui.render();
  const confirm = f.find('PackageDeliveryScreen'); await confirm.props.model.load(); confirm.props.model.setConfirmed(true);
  confirm.props.onBack(); f.ui.render(); const fresh = f.find('PackageDocumentReviewScreen');
  assert.notEqual(fresh.props.model, element.props.model); assert.deepEqual(fresh.props.model.getSnapshot().viewed, []);
  await fresh.props.model.load(); assert.equal(fresh.props.model.getSnapshot().review.nativePackageRecoveryVersion, 1);
  fresh.props.onBack(); f.ui.render(); const status = f.find('PackageDeliveryScreen'); assert.ok(status);
  await status.props.model.load(); assert.equal(status.props.model.getSnapshot().phase, 'draft');
  assert.equal(status.props.model.getSnapshot().review, null); assert.equal(status.props.model.getSnapshot().canRecover, true);
  assert.equal(f.find('PackagePreparationScreen'), undefined); assert.equal(f.model.isCurrent(), true);
  assert.equal(f.requests.filter(row => row.action === 'recover_native_document_package').length, 0);
  oldReview.unmount(); f.ui.unmount();
});

test('bound workspace forwards only visibly opened current source PDFs to form-reference confirmation', async () => {
  const seen = [], f = setup({recovery: true, formRuntime: {supports: () => true,
    async acknowledgeViewed(input) {seen.push(input); assert.equal(input.isCurrent(), true); return {acknowledged: false};}}});
  f.flags.attempt = 'empty'; const {oldReview, element} = await openSavedReview(f);
  assert.equal(seen.length, 1); assert.equal(seen[0].review.nativePackageRecoveryVersion, undefined);
  assert.equal(seen[0].userId, deliveryOwner); assert.equal(seen[0].documentIndex, 0);
  await element.props.model.open(0, 'print'); assert.equal(seen.length, 1);
  await element.props.model.open(0); assert.equal(seen.length, 2); assert.equal(seen[1].review.nativePackageRecoveryVersion, 1);
  assert.equal(f.requests.filter(row => row.action === 'recover_native_document_package').length, 0);
  f.ui.unmount(); assert.equal(seen[1].isCurrent(), false); oldReview.unmount();
});
