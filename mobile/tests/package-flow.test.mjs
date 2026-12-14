import {bindings, deliveryFlow, formRuntime} from './helpers/package-flow-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativePackageBindings} from '../src/packages/native-package-bindings.mjs';
import {createPackageFlow} from '../src/packages/package-flow.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
import {deliveryOwner} from './helpers/package-delivery-fixture.mjs';
import {nativePackageRuntimeFixture} from './helpers/native-package-runtime-fixture.mjs';
import {owner} from './helpers/package-create-recovery-fixture.mjs';
import {packageServer} from './helpers/document-package-library-fixture.mjs';

async function openHistory(f) {
  const history = f.flow.getSnapshot().model; await history.load();
  const id = history.getSnapshot().packages[0].id;
  await history.open(id, result => f.flow.openSaved(result, history)); return history;
}

test('actual saved-history binding routes current ordinary draft into native preparation without a signing action', async () => {
  const f = deliveryFlow({tracked: false}), old = await openHistory(f), state = f.flow.getSnapshot();
  assert.equal(state.route, 'preparation'); assert.equal(old.isCurrent(), false);
  assert.equal(await state.model.load(), true); assert.equal(state.model.getSnapshot().package.id, f.scenarios.empty.package.id);
  assert.equal(f.requests.some(row => /send|recover/.test(row.action)), false); assert.deepEqual(f.storageCalls, []);
  assert.equal(f.flow.history(state.model), true); assert.equal(f.flow.getSnapshot().route, 'history'); f.flow.dispose(); f.ui.unmount();
});

test('history -> saved signing status -> fresh PDFs -> unchecked same-ID confirmation -> Done returns fresh history', async () => {
  const f = deliveryFlow(); await openHistory(f); let state = f.flow.getSnapshot(); assert.equal(state.route, 'delivery');
  await state.model.load(); assert.equal(state.model.getSnapshot().phase, 'draft');
  await state.model.reviewSaved(input => f.flow.reviewSaved(input, state.model)); state = f.flow.getSnapshot(); assert.equal(state.route, 'review');
  await state.model.load(); assert.equal(await state.model.continue(() => {throw Error('Not viewed');}), false);
  await state.model.open(0); await state.model.continue(receipt => f.flow.confirm(receipt, state.model)); state = f.flow.getSnapshot();
  await state.model.load(); assert.equal(state.model.getSnapshot().phase, 'confirm_recovery'); assert.equal(state.model.getSnapshot().confirmed, false);
  state.model.setConfirmed(true); assert.equal(await state.model.send(), true);
  assert.equal(state.model.getSnapshot().attempt.documentId, 'doc-1');
  await state.model.complete(() => f.flow.history(state.model)); state = f.flow.getSnapshot(); assert.equal(state.route, 'history'); await state.model.load();
  assert.equal(state.model.getSnapshot().packages[0].sent, true);
  assert.equal(f.requests.filter(row => row.action === 'recover_native_document_package').length, 1);
  assert.equal(f.requests.filter(row => row.action === 'send_native_document_package').length, 0); assert.deepEqual(f.storageCalls, []);
  f.flow.dispose(); f.ui.unmount();
});

test('Back from recovery confirmation recreates PDF model with no viewed state and Back from PDFs restores read-only status', async () => {
  const f = deliveryFlow(); await openHistory(f); let state = f.flow.getSnapshot(); await state.model.load();
  await state.model.reviewSaved(input => f.flow.reviewSaved(input, state.model)); state = f.flow.getSnapshot(); await state.model.load(); await state.model.open(0);
  const viewed = state.model; await state.model.continue(receipt => f.flow.confirm(receipt, viewed)); state = f.flow.getSnapshot(); await state.model.load();
  state.model.setConfirmed(true); assert.equal(f.flow.backDelivery(state.model), true); state = f.flow.getSnapshot(); assert.notEqual(state.model, viewed);
  assert.deepEqual(state.model.getSnapshot().viewed, []); assert.equal(f.flow.backReview(state.model), true);
  state = f.flow.getSnapshot(); await state.model.load(); assert.equal(state.model.getSnapshot().phase, 'draft'); assert.equal(state.model.getSnapshot().review, null);
  f.flow.dispose(); f.ui.unmount();
});

test('actual new-package library/details/save routes into preparation; Back retains prior document selection', async () => {
  const f = nativePackageRuntimeFixture(), fetch = f.apiOptions.fetchImpl;
  f.apiOptions.fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.action === 'list_native_document_packages') return Response.json({ok: true, nativePackageDraftVersion: 1, nativePackageHistoryVersion: 1,
      ownerUserId: owner, packages: [], pageSize: 10, hasMore: false, nextCursor: null});
    if (['get_agent_document_package_catalog', 'validate_agent_document_package_selection'].includes(body.action)) {
      const result = packageServer(body); if (result.value.catalog) result.value.catalog.profileDocuments = {IABS: {status: 'available'}};
      return Response.json(result.value, {status: result.status});
    }
    return fetch(url, init);
  };
  const bound = bindings(f), flow = bound.bindings.createFlow({userId: owner, isCurrent: () => f.flags.current, formRuntime});
  let state = flow.getSnapshot(); await state.model.load(); flow.startLibrary(state.model); state = flow.getSnapshot(); await state.model.load();
  state.model.toggle('TXR-1507'); await state.model.review(); await state.model.continue(selection => flow.choose(selection, state.model)); state = flow.getSnapshot();
  assert.equal(state.route, 'details'); await state.model.load(); assert.equal(flow.backDetails(state.model), true); state = flow.getSnapshot();
  await state.model.load(); assert.deepEqual(state.model.getSnapshot().selectedCodes, ['TXR-1507']); await state.model.review();
  await state.model.continue(selection => flow.choose(selection, state.model)); state = flow.getSnapshot(); await state.model.load();
  state.model.changeClient(0, 'name', 'QA Client'); state.model.changeClient(0, 'email', 'qa@example.test'); await state.model.review(); await state.model.save();
  assert.equal(state.model.getSnapshot().package.saved, true); await state.model.continue(saved => flow.continueDetails(saved, state.model));
  assert.equal(flow.getSnapshot().route, 'preparation'); assert.equal(f.requests.filter(row => row.action === 'create_native_document_package_draft').length, 1);
  flow.dispose(); bound.ui.unmount();
});

test('stale callbacks, wrong-owner handoffs and failed next-screen construction preserve the current route', async () => {
  const f = deliveryFlow(); const history = f.flow.getSnapshot().model;
  const foreign = structuredClone(f.scenarios.draft.package); foreign.ownerUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  assert.throws(() => f.flow.openSaved({package: foreign}, history)); assert.equal(f.flow.getSnapshot().model, history);
  await openHistory(f); assert.equal(f.flow.openSaved({package: f.scenarios.draft.package}, history), false);
  f.flags.current = false; assert.equal(f.flow.getSnapshot().route, 'inactive'); f.flow.dispose(); f.ui.unmount();
});

test('hub wires current child callbacks and effect replay does not dispose its flow; account disposal hides everything', async () => {
  const f = deliveryFlow(); let flow;
  const host = packageDetailsHost({}, {onClose() {}}, ui => {
    const bound = createNativePackageBindings({...ui, ...f, uuid: {v4: () => 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'},
      RepresentationWorkspace: 'RepresentationWorkspace', ListingWorkspace: 'ListingWorkspace'});
    flow = bound.createFlow({userId: deliveryOwner, isCurrent: () => f.flags.current, formRuntime});
    return props => bound.Hub({flow, onClose: props.onClose});
  });
  assert.ok(host.nodes.some(row => row.type.name === 'PackageHistoryScreen')); host.replay(); await host.flush(); assert.equal(flow.isCurrent(), true);
  const history = host.nodes.find(row => row.type.name === 'PackageHistoryScreen'); await history.props.model.load(); await history.props.model.open(f.scenarios.draft.package.id, history.props.onOpen);
  host.render(); assert.ok(host.nodes.find(row => row.type.name === 'PackageDeliveryScreen'));
  f.flags.current = false; host.render(); assert.equal(host.nodes.length, 0); host.unmount(); flow.dispose(); f.flow.dispose(); f.ui.unmount();
});

test('failed child construction preserves the history model and surfaces a retryable navigation notice', async () => {
  const f = deliveryFlow(), flow = createPackageFlow({userId: deliveryOwner, isCurrent: () => true, formRuntime,
    bindings: {...f.bindings, createLibrary() {throw Error('PRIVATE');}}});
  const state = flow.getSnapshot(); assert.equal(flow.startLibrary(state.model), false); assert.equal(flow.getSnapshot().model, state.model);
  assert.equal(state.model.isCurrent(), true); assert.match(flow.getSnapshot().error, /saved work is kept/); assert.doesNotMatch(flow.getSnapshot().error, /PRIVATE/);
  flow.dispose(); f.flow.dispose(); f.ui.unmount();
});
