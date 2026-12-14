import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativePackageRuntime} from '../src/packages/native-package-runtime.mjs';
import {createPackageDelivery} from '../src/packages/package-delivery.mjs';
import {createPackageDeliveryScreen} from '../src/packages/package-delivery-screen.mjs';
import {createPackageDocumentReviewScreen} from '../src/packages/package-document-review-screen.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
import {packageDeliveryFixture, deliveryOwner, deliveryInput, deliveryStates} from './helpers/package-delivery-fixture.mjs';
const posts = f => f.requests.filter(row => ['send_native_document_package', 'recover_native_document_package'].includes(row.action));
function setup(options = {}) {
  const f = packageDeliveryFixture({statusOnly: true, recovery: true, ...options});
  const runtime = createNativePackageRuntime({...f, uuid: {v4: () => deliveryStates.review.package.requestId}});
  const session = runtime.createSession({userId: deliveryOwner, isCurrent: () => f.flags.current});
  return {...f, session};
}
async function reviewed(f) {
  const status = f.session.createDelivery({packageId: deliveryInput.packageId}); await status.load();
  let input; assert.equal(await status.reviewSaved(value => {input = value;}), true);
  const pdf = f.session.createRecoveryDocumentReview(input); assert.equal(await pdf.load(), true);
  assert.equal(await pdf.continue(() => {throw Error('must open PDFs');}), false);
  for (const row of pdf.getSnapshot().review.documents) assert.equal(await pdf.open(row.index), true);
  let receipt; assert.equal(await pdf.continue(value => {receipt = value;}), true);
  const model = f.session.createDelivery({packageId: deliveryInput.packageId, receipt});
  assert.equal(await model.load(), true); return {status, pdf, model, receipt};
}

test('UUID-only saved draft checks the same ID before fresh PDF review and unchecked same-ID Send', async () => {
  const f = setup(), {model, receipt} = await reviewed(f);
  assert.equal(model.getSnapshot().phase, 'confirm_recovery'); assert.equal(model.getSnapshot().confirmed, false);
  assert.equal(await model.send(), false); assert.equal(posts(f).length, 0);
  assert.deepEqual(f.requests.slice(0, 3).map(row => row.action), ['get_native_document_package_delivery', 'get_native_document_package_delivery', 'check_native_document_package_delivery']);
  assert.equal(receipt.review.documentId, 'doc-1'); model.setConfirmed(true);
  assert.equal(await model.send(), true); const result = model.getSnapshot().attempt;
  assert.equal(result.documentId, 'doc-1'); assert.equal(result.recovered, true); assert.equal(result.providerRequestCreated, false);
  assert.equal(posts(f).length, 1); assert.equal(posts(f)[0].action, 'recover_native_document_package');
  assert.equal(posts(f)[0].expectedDocumentId, 'doc-1'); assert.deepEqual(posts(f)[0].viewedDocuments, [0]);
  assert.deepEqual(f.storageCalls, []); f.session.dispose();
});

test('saved Draft action is read-only and changed provider state stops before PDF review', async () => {
  const f = setup(), status = f.session.createDelivery({packageId: deliveryInput.packageId}); await status.load();
  f.flags.checkSent = true; let opened = 0;
  assert.equal(await status.reviewSaved(() => {opened++;}), false);
  assert.equal(status.getSnapshot().phase, 'sent'); assert.equal(opened, 0); assert.equal(posts(f).length, 0); f.session.dispose();
});

test('source selection cannot be guessed for legacy UUID-only drafts, but original PDF receipt can supply it', async () => {
  const f = setup({transform: states => {states.draft.recoverySelection = null; states.draftCheck.recoverySelection = null;}});
  const status = f.session.createDelivery({packageId: deliveryInput.packageId}); await status.load();
  assert.equal(status.getSnapshot().canRecover, false); let input;
  assert.equal(await status.reviewSaved(value => {input = value;}), false); assert.equal(input, undefined);
  const original = createPackageDelivery({userId: deliveryOwner, packageId: deliveryInput.packageId, receipt: f.receipt, services: f.services, isCurrent: () => true});
  await original.load(); assert.equal(original.getSnapshot().canRecover, true);
  assert.equal(await original.reviewSaved(value => {input = value;}), true);
  assert.deepEqual(input.agreementIds, deliveryInput.agreementIds); assert.equal(posts(f).length, 0); f.session.dispose();
});

test('changed provider ID, source fingerprint or checked identity cannot open saved review', async () => {
  for (const key of ['documentId', 'packageFingerprint']) {
    const f = setup({transform: states => {states.draftCheck[key] = key === 'documentId' ? 'other-document' : 'b'.repeat(64);}});
    const status = f.session.createDelivery({packageId: deliveryInput.packageId}); await status.load();
    assert.equal(await status.reviewSaved(() => {throw Error('must not open');}), false);
    assert.match(status.getSnapshot().error, /could not be opened/); assert.equal(posts(f).length, 0); f.session.dispose();
  }
});

test('unconfirmed creation and terminal states never expose recovery or send', async () => {
  for (const attempt of ['unknown', 'saved', 'signed', 'void']) {
    const f = setup(); f.flags.attempt = attempt;
    const model = f.session.createDelivery({packageId: deliveryInput.packageId}); await model.load();
    assert.equal(model.getSnapshot().canRecover, false); assert.equal(await model.reviewSaved(() => {throw Error('must not open');}), false);
    assert.equal(model.setConfirmed(true), false); assert.equal(posts(f).length, 0); f.session.dispose();
  }
});

test('changed attempt fingerprint invalidates fresh PDF view receipt before confirmation', async () => {
  const f = setup(); const pdf = f.session.createRecoveryDocumentReview(f.scenarios.recoveryInput); await pdf.load(); await pdf.open(0);
  f.scenarios.recoveryReview.recoveryFingerprint = 'b'.repeat(64); let continued = false;
  assert.equal(await pdf.continue(() => {continued = true;}), false); assert.equal(continued, false);
  assert.equal(pdf.getSnapshot().phase, 'changed'); assert.deepEqual(pdf.getSnapshot().viewed, []); assert.equal(posts(f).length, 0); f.session.dispose();
});

test('saved request changing after confirmation load suppresses recovery Send', async () => {
  const f = setup(), {model} = await reviewed(f); model.setConfirmed(true); f.flags.attempt = 'saved';
  assert.equal(await model.send(), false); assert.equal(model.getSnapshot().phase, 'sent'); assert.equal(posts(f).length, 0); f.session.dispose();
});

test('unknown recovery response never repeats POST after reload, checking or checkbox changes', async () => {
  const f = setup(), {model} = await reviewed(f); f.flags.recoverFails = true; model.setConfirmed(true);
  assert.equal(await model.send(), false); assert.equal(model.getSnapshot().phase, 'uncertain');
  assert.equal(model.setConfirmed(true), false); await model.checkStatus(); await model.load();
  assert.equal(await model.send(), false); assert.equal(posts(f).length, 1);
  assert.equal(model.getSnapshot().submitted, true); assert.doesNotMatch(model.getSnapshot().error || '', /PRIVATE/); f.session.dispose();
});

test('native saved-request screens show Review first, and fresh consent gates the distinct Send label', async () => {
  const f = setup(), status = f.session.createDelivery({packageId: deliveryInput.packageId}); let input;
  const ui = packageDetailsHost(status, {onReviewSaved: value => {input = value;}}, createPackageDeliveryScreen); await ui.flush();
  assert.ok(ui.button('Review saved request')); assert.equal(ui.button('Send saved request'), undefined);
  await ui.button('Review saved request').props.onPress(); assert.deepEqual(input, f.scenarios.recoveryInput);
  const pdf = f.session.createRecoveryDocumentReview(input), documents = packageDetailsHost(pdf, {}, createPackageDocumentReviewScreen); await documents.flush();
  assert.match(documents.text, /Review saved request PDFs/); assert.match(documents.text, /Open every PDF again/);
  await pdf.open(0); let receipt; await pdf.continue(value => {receipt = value;});
  const delivery = f.session.createDelivery({packageId: deliveryInput.packageId, receipt});
  const confirm = packageDetailsHost(delivery, {}, createPackageDeliveryScreen); await confirm.flush();
  assert.match(confirm.text, /Confirm saved signature request/); assert.equal(confirm.button('Send saved request').props.disabled, true);
  const checkbox = confirm.nodes.find(row => row.props.accessibilityRole === 'checkbox'); assert.equal(checkbox.props.accessibilityState.checked, false);
  checkbox.props.onPress(); confirm.render(); assert.equal(confirm.button('Send saved request').props.disabled, false);
  assert.equal(confirm.button('Send to these signers'), undefined); assert.equal(posts(f).length, 0);
  confirm.unmount(); documents.unmount(); ui.unmount(); f.session.dispose();
});

test('late recovery response after account disposal cannot surface contacts or deliver a callback', async () => {
  const f = setup(), {model} = await reviewed(f); let release;
  f.flags.onRequest = body => body.action === 'recover_native_document_package' ? new Promise(resolve => {release = resolve;}) : undefined;
  model.setConfirmed(true); const pending = model.send(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(await model.send(), false); f.flags.current = false; f.session.dispose(); release();
  assert.equal(await pending, false); assert.equal(model.getSnapshot().review, null); assert.equal(model.getSnapshot().attempt, null);
  assert.equal(posts(f).length, 1);
});
