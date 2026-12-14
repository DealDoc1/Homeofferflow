import {visibleHistoryFixture as setup} from './helpers/package-visible-history-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPackageDeliveryScreen} from '../src/packages/package-delivery-screen.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
import {owner, reference, key, details} from './helpers/package-create-recovery-fixture.mjs';
import {deliveryFlow} from './helpers/package-flow-fixture.mjs';
test('reopened current package keeps reference until foreground content layout, then actual SDK cleanup permits a distinct new create', async () => {
  const f = await setup(); assert.equal(f.values.get(key), reference); f.setVisible(false); f.layout(); await f.screen.flush(); assert.equal(f.values.get(key), reference);
  f.setVisible(true); f.layout(); await f.screen.flush(); assert.equal(f.values.has(key), false);
  const reads = f.requests.filter(row => row.action === 'get_native_document_package_attempt').length;
  f.layout(); await f.screen.flush(); assert.equal(f.requests.filter(row => row.action === 'get_native_document_package_attempt').length, reads);
  const session = f.bound.runtime.createSession({userId: owner, isCurrent: () => true}); const next = await session.save(details());
  assert.notEqual(next.package.id, f.saved.id); assert.notEqual(next.requestId, reference); assert.equal(f.rows.size, 2);
  assert.equal(f.requests.filter(row => row.action === 'create_native_document_package_draft').length, 2); session.dispose(); f.close();
});

test('cleanup failure shows a check-only retry in actual hub without blocking current preparation or clearing saved work', async () => {
  const f = await setup(); f.flags.failDelete = true; f.layout(); await f.screen.flush(); f.hub.render();
  assert.equal(f.values.get(key), reference); assert.match(f.hub.text, /continue with this package/); assert.ok(f.hub.button('Check saved package'));
  assert.equal(f.flow.getSnapshot().route, 'preparation'); assert.equal(f.screen.model.getSnapshot().canPrepare, true);
  const reads = f.requests.filter(row => row.action === 'get_native_document_package_attempt').length;
  f.layout(); await f.screen.flush(); assert.equal(f.requests.filter(row => row.action === 'get_native_document_package_attempt').length, reads);
  f.flags.failDelete = false; await f.hub.button('Check saved package').props.onPress(); f.hub.render();
  assert.equal(f.hub.button('Check saved package'), undefined); assert.equal(f.values.has(key), false);
  assert.equal(f.requests.filter(row => /send|recover_native/.test(row.action)).length, 0); f.close();
});

test('changed server version, unrelated pending package and stale old-layout callback do not clear references', async () => {
  const changed = await setup(); changed.rows.get(owner + ':' + reference).version++; changed.layout(); await changed.screen.flush(); assert.equal(changed.values.get(key), reference); changed.close();
  const unrelated = await setup(); unrelated.values.set(key, unrelated.saved.id); unrelated.layout(); await unrelated.screen.flush(); assert.equal(unrelated.values.get(key), unrelated.saved.id); unrelated.close();
  const stale = await setup(); const model = stale.flow.getSnapshot().model; stale.flow.history(model); stale.layout(); await stale.screen.flush(); assert.equal(stale.values.get(key), reference); stale.close();
});

test('saved signing-status text layout forwards the current owned package but loading and mere mounting do not', async () => {
  const f = deliveryFlow(); const history = f.flow.getSnapshot().model; f.flow.openSaved({package: f.scenarios.draft.package}, history);
  const model = f.flow.getSnapshot().model; let shown;
  const ui = packageDetailsHost(model, {onPackageVisible: saved => {shown = saved;}}, createPackageDeliveryScreen); await ui.flush();
  assert.equal(shown, undefined); ui.nodes.find(row => typeof row.props.onLayout === 'function').props.onLayout();
  assert.equal(shown.id, f.scenarios.draft.package.id); ui.unmount(); f.flow.dispose(); f.ui.unmount();
});

test('backgrounding during the owned check retains recovery; foreground check-only retry completes safely', async () => {
  const f = await setup(); let release; f.flags.checkGate = new Promise(resolve => {release = resolve;});
  f.layout(); await f.screen.flush(); f.setVisible(false); release(); await f.screen.flush();
  assert.equal(f.values.get(key), reference); assert.equal(f.flow.getSnapshot().canRetryRecovery, true);
  f.setVisible(true); f.flags.checkGate = null; await f.flow.retryRecovery(f.flow.getSnapshot().model);
  assert.equal(f.values.has(key), false); f.close();
});
