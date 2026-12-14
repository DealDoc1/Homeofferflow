import test from 'node:test';
import assert from 'node:assert/strict';
import {nativePackageReviewFixture, actualPackageReview} from './helpers/native-package-review-fixture.mjs';
import {createPackageDocumentReviewScreen} from '../src/packages/package-document-review-screen.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
import {packagePreparationFixture, sourceId} from './helpers/native-package-preparation-fixture.mjs';
import {createPackagePreparationWorkspace} from '../src/packages/package-preparation-workspace.mjs';
import {createPackageDocumentReview} from '../src/packages/package-document-review.mjs';
import {reviewInput, reviewOwner} from './helpers/native-package-review-fixture.mjs';

test('only a confirmed visible PDF permits continuation; print/share do not count or claim delivery', async () => {
  const f = nativePackageReviewFixture(); await f.model.load(); let result;
  assert.equal(await f.model.continue(value => {result = value;}), false);
  assert.equal(await f.model.open(0, 'print'), true); assert.equal(f.model.getSnapshot().canContinue, false);
  assert.match(f.model.getSnapshot().outputMessage, /confirm printing/);
  assert.equal(await f.model.open(0, 'share'), true); assert.equal(f.model.getSnapshot().canContinue, false);
  assert.equal(await f.model.open(0), true); assert.deepEqual(f.model.getSnapshot().viewed, [0]);
  assert.equal(await f.model.continue(value => {result = value;}), true);
  assert.deepEqual(result.viewedDocuments, [0]); assert.equal(result.review.sent, false);
  assert.equal(await f.model.continue(() => {throw Error('must not repeat');}), false);
  assert.equal(await f.model.open(0), false); await f.model.dispose();
});

test('unconfirmed viewer, stale fingerprint and source changes cannot keep a viewed receipt', async () => {
  const f = nativePackageReviewFixture(); await f.model.load(); f.flags.unconfirmed = true;
  assert.equal(await f.model.open(0), false); assert.equal(f.model.getSnapshot().canContinue, false);
  f.flags.unconfirmed = false; assert.equal(await f.model.open(0), true);
  f.raw.packageFingerprint = 'b'.repeat(64);
  assert.equal(await f.model.continue(() => {}), false); assert.equal(f.model.getSnapshot().phase, 'changed');
  assert.deepEqual(f.model.getSnapshot().viewed, []); assert.equal(f.model.getSnapshot().review, null);
});

test('a change while the viewer is opening clears visibility; late completion after disposal stays closed', async () => {
  const f = nativePackageReviewFixture(); await f.model.load();
  f.flags.onPreview = () => {f.raw.packageFingerprint = 'b'.repeat(64);};
  assert.equal(await f.model.open(0), false); assert.equal(f.model.getSnapshot().phase, 'changed');
  f.raw.packageFingerprint = actualPackageReview.review.packageFingerprint;
  await f.model.load(); let release;
  f.flags.onPreview = () => new Promise(resolve => {release = resolve;});
  const pending = f.model.open(0); await new Promise(resolve => setImmediate(resolve));
  await f.model.dispose(); release(); assert.equal(await pending, false); assert.equal(f.model.getSnapshot().phase, 'closed');
});

test('overlapping opens do not duplicate downloads; returned PDF buffers are erased', async () => {
  const f = nativePackageReviewFixture(); await f.model.load(); let release;
  let downloaded; const original = f.services.loadPdf;
  f.services.loadPdf = async (...args) => {downloaded = await original(...args); return downloaded;};
  f.flags.onPreview = () => new Promise(resolve => {release = resolve;});
  const pending = f.model.open(0); assert.equal(await f.model.open(0), false);
  await new Promise(resolve => setImmediate(resolve)); release(); assert.equal(await pending, true);
  assert.equal(f.requests.filter(row => row.action === 'preview_native_document_package').length, 1);
  assert.ok(downloaded.every(value => value === 0));
});

test('native screen presents documents and actual signers with gated Continue and honest output messages', async () => {
  const f = nativePackageReviewFixture(), ui = packageDetailsHost(f.model, {onContinue: async () => {}}, createPackageDocumentReviewScreen);
  await ui.flush(); assert.match(ui.text, /Review package documents/); assert.match(ui.text, /General Information/);
  assert.match(ui.text, /qa@example.test/); assert.match(ui.text, /Not opened/);
  assert.equal(ui.button('Continue to signature details').props.disabled, true);
  await ui.button('Print PDF 1').props.onPress(); ui.render(); assert.match(ui.text, /confirm printing/);
  assert.equal(ui.button('Continue to signature details').props.disabled, true);
  await ui.button('Open PDF 1').props.onPress(); ui.render(); assert.match(ui.text, /Opened/);
  assert.equal(ui.button('Continue to signature details').props.disabled, false);
  assert.doesNotMatch(ui.text, /https?:|file_base64/); ui.unmount();
});

test('preparation workspace opens the pinned review and returns to the same editable parent', async () => {
  const parent = await packagePreparationFixture(), f = nativePackageReviewFixture(); let opened;
  const ui = packageDetailsHost(parent.model, {userId: f.raw.package.ownerUserId, formRuntime: {supports: () => true}},
    ({React}) => createPackagePreparationWorkspace({React, PreparationScreen: 'PreparationScreen', RepresentationWorkspace: 'RepresentationWorkspace',
      ListingWorkspace: 'ListingWorkspace', DocumentReviewScreen: 'DocumentReviewScreen', createDocumentReview: context => {opened = context; return f.model;}}));
  await parent.model.load(); parent.model.toggle('agreement:' + sourceId); assert.equal(await parent.model.review(), true);
  const preparation = ui.nodes.find(row => row.type === 'PreparationScreen');
  await parent.model.continue(preparation.props.onContinue); ui.render();
  const review = ui.nodes.find(row => row.type === 'DocumentReviewScreen'); assert.ok(review);
  assert.equal(opened.input.packageId, parent.saved.id); assert.equal(opened.input.expectedVersion, parent.saved.version);
  assert.deepEqual(opened.input.agreementIds, [sourceId]); assert.equal(opened.isCurrent(), true);
  review.props.onBack(); ui.render(); assert.ok(ui.nodes.find(row => row.type === 'PreparationScreen'));
  assert.equal(parent.model.isCurrent(), true); assert.equal(parent.model.getSnapshot().phase, 'ready');
  assert.equal(parent.model.getSnapshot().continued, false); ui.unmount();
});

test('each separate PDF must open; disposing an old review twice cannot clear a new viewer', async () => {
  const f = nativePackageReviewFixture(), secondId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  f.raw.agreementIds.push(secondId); const first = f.raw.documents[0];
  first.documentCodes = ['TXR-1507']; first.documentNames = [first.documentNames[0]];
  f.raw.documents.push({...first, index: 1, formCode: 'TXR-1506', fileName: 'HomeOfferFlow_TXR_1506.pdf', sourceId: secondId,
    documentCodes: ['TXR-1506'], documentNames: ['General Information and Notice to Consumers']});
  f.services.loadPdf = async () => Uint8Array.from([37, 80, 68, 70, 45]);
  const model = createPackageDocumentReview({userId: reviewOwner, input: {...reviewInput, agreementIds: [...f.raw.agreementIds]},
    services: f.services, isCurrent: () => true});
  await model.load(); assert.equal(await model.open(0), true); assert.equal(model.getSnapshot().canContinue, false);
  await model.open(0); assert.deepEqual(model.getSnapshot().viewed, [0]);
  await model.open(1); assert.equal(model.getSnapshot().canContinue, true);
  const before = f.clears(); await model.dispose(); await model.dispose(); assert.equal(f.clears(), before + 1);
});
