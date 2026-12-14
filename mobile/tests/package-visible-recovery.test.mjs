import test from 'node:test';
import assert from 'node:assert/strict';
import {packageRecoveryFixture, details, owner, reference, packageId, key, packageRow} from './helpers/package-create-recovery-fixture.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));

test('visible owned package acknowledgement clears matching reference and a new session can create a separate package', async () => {
  const f = packageRecoveryFixture(), r = f.create(); const result = await r.save(f.context, details());
  assert.deepEqual(await r.acknowledgeVisible(f.context, result.package), {acknowledged: true, id: packageId}); assert.equal(f.values.has(key), false);
  await assert.rejects(r.save(f.context, details()), {code: 'package_already_saved'});
  await f.create().save(f.context, details()); assert.equal(f.ids(), 2); assert.notEqual(f.values.get(key), reference);
});

test('absent, unrelated and legacy null request references are never removed or looked up', async () => {
  for (const mode of ['none', 'unrelated', 'legacy']) {
    const f = packageRecoveryFixture(); if (mode !== 'none') f.values.set(key, reference);
    const row = packageRow(); if (mode === 'unrelated') row.requestId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'; if (mode === 'legacy') row.requestId = null;
    assert.deepEqual(await f.create().acknowledgeVisible(f.context, row), {acknowledged: false});
    assert.equal(f.calls.some(row => row.kind === 'lookup' || row.kind === 'remove'), false); assert.equal(f.values.get(key), mode === 'none' ? undefined : reference);
  }
});

test('changed full saved state, missing record, foreign account and replaced request cannot be acknowledged', async () => {
  for (const change of ['version', 'clients', 'missing', 'foreign', 'reference']) {
    const f = packageRecoveryFixture(), r = f.create(), saved = (await r.save(f.context, details())).package;
    if (change === 'version') f.rows.get(owner + ':' + reference).version++;
    if (change === 'clients') f.rows.get(owner + ':' + reference).clientInfo.parties[0].name = 'Changed QA';
    if (change === 'missing') f.rows.clear(); if (change === 'foreign') saved.ownerUserId = packageId;
    if (change === 'reference') saved.requestId = packageId;
    if (change === 'reference') assert.deepEqual(await r.acknowledgeVisible(f.context, saved), {acknowledged: false});
    else await assert.rejects(r.acknowledgeVisible(f.context, saved));
    assert.equal(f.values.get(key), reference); assert.equal(f.calls.some(row => row.kind === 'remove'), false);
  }
});

test('input is captured before owned lookup and reference is rechecked before removal', async () => {
  for (const replace of [false, true]) {
    const f = packageRecoveryFixture(); const saved = (await f.create().save(f.context, details())).package; let release;
    const r = f.create({loadAttempt: async () => {await new Promise(resolve => {release = resolve;}); return packageRow();}});
    const pending = r.acknowledgeVisible(f.context, saved); await tick(); saved.version = 99;
    if (replace) f.values.set(key, packageId); release();
    if (replace) {await assert.rejects(pending); assert.equal(f.values.get(key), packageId);} else assert.equal((await pending).acknowledged, true);
  }
});

test('account/foreground lifetime changes during lookup prevent cleanup', async () => {
  const f = packageRecoveryFixture(); const saved = (await f.create().save(f.context, details())).package; let release;
  const r = f.create({loadAttempt: async () => {await new Promise(resolve => {release = resolve;}); return packageRow();}});
  const pending = r.acknowledgeVisible(f.context, saved); await tick(); f.flags.current = false; release(); await assert.rejects(pending, {code: 'account_changed'});
  assert.equal(f.values.get(key), reference); assert.equal(f.calls.some(row => row.kind === 'remove'), false);
});

test('failed removal/read-back retains reference and explicit retry can finish without creating or sending', async () => {
  const f = packageRecoveryFixture(), r = f.create(), saved = (await r.save(f.context, details())).package;
  f.flags.failDelete = true; await assert.rejects(r.acknowledgeVisible(f.context, saved), {code: 'package_reference_storage'}); assert.equal(f.values.get(key), reference);
  f.flags.failDelete = false; const remove = f.storage.removeItem; f.storage.removeItem = async () => {};
  await assert.rejects(r.acknowledgeVisible(f.context, saved), {code: 'package_reference_storage'}); assert.equal(f.values.get(key), reference); f.storage.removeItem = remove;
  assert.equal((await r.acknowledgeVisible(f.context, saved)).acknowledged, true); assert.equal(f.calls.filter(row => row.kind === 'create').length, 1);
});

test('timed-out noncancellable cleanup keeps the shared device lane until it actually settles', async () => {
  const f = packageRecoveryFixture({timeoutMs: 10}), saved = (await f.create().save(f.context, details())).package; let release;
  f.flags.deleteGate = new Promise(resolve => {release = resolve;});
  const pending = f.create().acknowledgeVisible(f.context, saved); await assert.rejects(pending, {code: 'package_save_unconfirmed'});
  await assert.rejects(f.create().recover(f.context)); assert.equal(f.values.get(key), reference); release(); await tick();
  assert.deepEqual(await f.create().recover(f.context), {kind: 'none'});
});
