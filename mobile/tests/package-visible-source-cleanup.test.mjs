import test from 'node:test';
import assert from 'node:assert/strict';
import {createPackageFormRuntime} from '../src/packages/package-form-runtime.mjs';
import {createPackageDocumentReviewScreen} from '../src/packages/package-document-review-screen.mjs';
import {createNativePackageRuntime} from '../src/packages/native-package-runtime.mjs';
import {packageDeliveryFixture, deliveryOwner, deliveryInput} from './helpers/package-delivery-fixture.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
import {nativeDeliveryRuntimeFixture} from './helpers/native-representation-delivery-runtime-fixture.mjs';
import {listingSaveFixture} from './helpers/listing-save-fixture.mjs';
import {consumerFormFixture} from './helpers/consumer-form-fixture.mjs';

function setup({recovery = false, acknowledgeViewed = async ({review, documentIndex}) => ({acknowledged: true, id: review.documents[documentIndex].sourceId})} = {}) {
  const f = packageDeliveryFixture({recovery}), runtime = createNativePackageRuntime({...f, uuid: {v4: () => f.scenarios.review.package.requestId}});
  const session = runtime.createSession({userId: deliveryOwner, isCurrent: () => f.flags.current});
  const model = recovery ? session.createRecoveryDocumentReview(f.scenarios.recoveryInput, {acknowledgeViewed})
    : session.createDocumentReview(deliveryInput, {acknowledgeViewed});
  return {...f, session, model};
}

test('only confirmed PDF preview runs a source-bound cleanup, in ordinary and same-ID recovery review', async () => {
  for (const recovery of [false, true]) {
    const seen = [], f = setup({recovery, acknowledgeViewed: async input => {seen.push(input); return {acknowledged: false};}});
    await f.model.load(); assert.equal(await f.model.confirmViewed(0), false); assert.equal(seen.length, 0);
    await f.model.open(0, 'print'); await f.model.open(0, 'share'); assert.equal(seen.length, 0);
    await f.model.open(0); assert.equal(seen.length, 1); assert.equal(seen[0].review.package.ownerUserId, deliveryOwner);
    assert.equal(seen[0].documentIndex, 0); assert.equal(seen[0].isCurrent(), true); assert.equal(f.model.getSnapshot().canContinue, true);
    f.session.dispose();
  }
});

test('failed viewer and changed package never acknowledge saved-form creation', async () => {
  let calls = 0; const f = setup({acknowledgeViewed: async () => {calls++; return {acknowledged: false};}});
  await f.model.load(); f.pdfPreview.open = async () => ({opened: false}); assert.equal(await f.model.open(0), false);
  assert.equal(calls, 0); f.pdfPreview.open = async () => {f.scenarios.empty.package.version++; return {opened: true};};
  assert.equal(await f.model.open(0), false); assert.equal(calls, 0); assert.equal(f.model.getSnapshot().phase, 'changed'); f.session.dispose();
});

test('cleanup failures retain Opened state and permit continuing this package or a check-only retry without downloading again', async () => {
  let fail = true, calls = 0;
  const f = setup({acknowledgeViewed: async ({review}) => {calls++; if (fail) throw Error('PRIVATE'); return {acknowledged: true, id: review.documents[0].sourceId};}});
  const ui = packageDetailsHost(f.model, {onContinue() {}}, createPackageDocumentReviewScreen); await ui.flush();
  assert.equal(await f.model.open(0), true); ui.render();
  assert.deepEqual(f.model.getSnapshot().viewed, [0]); assert.deepEqual(f.model.getSnapshot().cleanupPending, [0]);
  assert.equal(ui.button('Continue to signature details').props.disabled, false); assert.ok(ui.button('Check saved form 1'));
  assert.doesNotMatch(ui.text, /PRIVATE/); const downloads = f.requests.filter(row => row.action === 'preview_native_document_package').length;
  fail = false; await ui.button('Check saved form 1').props.onPress(); ui.render();
  assert.equal(ui.button('Check saved form 1'), undefined); assert.equal(ui.button('Continue to signature details').props.disabled, false);
  assert.equal(f.requests.filter(row => row.action === 'preview_native_document_package').length, downloads); assert.equal(calls, 2);
  ui.unmount(); f.session.dispose();
});

test('late cleanup replies after account disposal cannot restore a private viewed receipt', async () => {
  let release; const gate = new Promise(resolve => {release = resolve;});
  const f = setup({acknowledgeViewed: async () => {await gate; return {acknowledged: false};}}); await f.model.load();
  const pending = f.model.open(0); await new Promise(resolve => setImmediate(resolve)); f.flags.current = false; f.session.dispose(); release();
  assert.equal(await pending, false); assert.equal(f.model.getSnapshot().review, null); assert.deepEqual(f.model.getSnapshot().viewed, []);
});

test('actual representation/listing/consumer runtimes clear exact current sources using existing SDK reads and device-only storage', async () => {
  for (const code of ['TXR-1507', 'TXR-1101', 'TXR-1102', 'TXR-1506', 'TXR-1508']) {
    const rep = nativeDeliveryRuntimeFixture(), listing = listingSaveFixture(), consumer = consumerFormFixture();
    let source, base;
    if (code === 'TXR-1507') {base = rep.session(); source = (await rep.create(base)).agreement;}
    else if (code.startsWith('TXR-11')) {base = listing.session(); const model = await listing.interview(base, code); source = (await base.save(model.collect())).agreement;}
    else {base = consumer.session(); const model = await consumer.interview(base, code); source = (await base.save(model.collect())).agreement;}
    base.dispose(); const f = packageDeliveryFixture();
    // Protocol-shape variation binds the actual saved fixture to the package source.
    const raw = structuredClone(f.receipt.review); raw.nativePackageReviewVersion = 1;
    raw.package.ownerUserId = source.userId; raw.package.documents = [code]; raw.agreementIds = [source.id];
    Object.assign(raw.documents[0], {sourceId: source.id, sourceVersion: source.version, formCode: code,
      fileName: 'HomeOfferFlow_' + code.replaceAll('-', '_') + '.pdf', documentCodes: [code], documentNames: [code], informationOnly: []});
    const formRuntime = createPackageFormRuntime({packageRuntime: {createSession() {}}, representationRuntime: rep.runtime, listingRuntime: listing.runtime, consumerRuntime: consumer.runtime});
    const target = code === 'TXR-1507' ? rep : code.startsWith('TXR-11') ? listing : consumer;
    assert.equal(target.values.size, 1);
    await assert.rejects(formRuntime.acknowledgeViewed({userId: source.userId, review: {...raw, documents: [{...raw.documents[0], sourceVersion: '2026-12-01T00:00:00Z'}]}, documentIndex: 0, isCurrent: () => true}));
    assert.equal(target.values.size, 1);
    const result = await formRuntime.acknowledgeViewed({userId: source.userId, review: raw, documentIndex: 0, isCurrent: () => true});
    assert.deepEqual(result, {acknowledged: true, id: source.id}); assert.equal(target.values.size, 0);
    assert.deepEqual(await formRuntime.acknowledgeViewed({userId: source.userId, review: raw, documentIndex: 0, isCurrent: () => true}), {acknowledged: false});
    const events = code === 'TXR-1507' ? rep.events : target.requests;
    assert.equal(events.filter(row => row.body && /send|signing|recover.*packet/.test(row.body.action || '')).length, 0);
  }
});
