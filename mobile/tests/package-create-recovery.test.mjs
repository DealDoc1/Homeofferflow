import test from 'node:test';
import assert from 'node:assert/strict';
import {packageRecoveryFixture, details, owner, reference, packageId, key, packageRow} from './helpers/package-create-recovery-fixture.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));
const acknowledgement = {requestId: reference, packageId, expectedVersion: 1};

test('save verifies and persists only an account-bound UUID before any create, with no client data in storage', async () => {
  const f = packageRecoveryFixture(), recovery = f.create(); const result = await recovery.save(f.context, details());
  assert.equal(result.package.id, packageId); assert.equal(result.recovered, false); assert.equal(f.values.get(key), reference);
  const write = f.calls.findIndex(call => call.kind === 'set'), create = f.calls.findIndex(call => call.kind === 'create');
  assert.ok(write >= 0 && create > write); assert.ok(f.calls.slice(write + 1, create).some(call => call.kind === 'get'));
  assert.deepEqual([...f.values], [[key, reference]]); assert.doesNotMatch(JSON.stringify(f.calls.filter(call => ['set', 'remove'].includes(call.kind))), /QA Buyer|qa@example/);
});

test('restart recovers an existing package with the same reference and never submits changed client details', async () => {
  const f = packageRecoveryFixture(); await f.create().save(f.context, details()); const restarted = f.create();
  const found = await restarted.recover(f.context); assert.equal(found.kind, 'saved_package'); assert.equal(found.package.id, packageId);
  const changed = details(); changed.clientInfo.parties[0].name = 'Different QA Buyer';
  const result = await restarted.save(f.context, changed); assert.equal(result.recovered, true); assert.equal(result.package.clientInfo.parties[0].name, 'QA Buyer');
  assert.equal(f.calls.filter(call => call.kind === 'create').length, 1); assert.equal(f.ids(), 1);
});

test('lost reply resolves by one owned read; a failed read retains the reference for later recovery', async () => {
  const f = packageRecoveryFixture(); f.flags.lost = true;
  assert.equal((await f.create().save(f.context, details())).recovered, true); assert.equal(f.ids(), 1);
  assert.equal(f.calls.filter(call => call.kind === 'create').length, 1);
  const g = packageRecoveryFixture(); g.flags.lost = true; g.flags.failReadAfterWrite = true;
  await assert.rejects(g.create().save(g.context, details()), error => error.code === 'package_save_unconfirmed' && !error.message.includes('PRIVATE'));
  assert.equal(g.values.get(key), reference); g.flags.failReadAfterWrite = false;
  assert.equal((await g.create().recover(g.context)).package.id, packageId); assert.equal(g.ids(), 1);
});

test('fresh absence is read-only; an unsaved retained reference is reused rather than replaced', async () => {
  const f = packageRecoveryFixture(), recovery = f.create(); assert.deepEqual(await recovery.recover(f.context), {kind: 'none'});
  assert.equal(f.calls.length, 1); assert.equal(f.ids(), 0); f.values.set(key, reference);
  assert.deepEqual(await recovery.recover(f.context), {kind: 'not_found', requestId: reference});
  await recovery.save(f.context, details()); assert.equal(f.ids(), 0); assert.equal(f.calls.filter(call => call.kind === 'create').length, 1);
});

test('unsupported server, corrupt storage, failed writes and unconfirmed persistence never reach create', async () => {
  for (const kind of ['unsupported', 'corrupt', 'failed', 'unconfirmed']) {
    const f = packageRecoveryFixture();
    if (kind === 'unsupported') f.flags.capable = false;
    if (kind === 'corrupt') f.values.set(key, 'PRIVATE');
    if (kind === 'failed') f.flags.failWrite = true;
    if (kind === 'unconfirmed') f.flags.skipWrite = true;
    await assert.rejects(f.create().save(f.context, details()), error => ['package_server_version', 'package_reference_storage'].includes(error.code) && !error.message.includes('PRIVATE'));
    assert.equal(f.calls.filter(call => call.kind === 'create').length, 0);
    if (['unsupported', 'corrupt'].includes(kind)) assert.equal(f.ids(), 0);
  }
});

test('noncancellable storage keeps its lane after timeout until it actually settles', async () => {
  const f = packageRecoveryFixture({timeoutMs: 10}); let release;
  f.flags.storeGate = new Promise(resolve => release = resolve); const first = f.create();
  await assert.rejects(first.save(f.context, details()), {code: 'package_save_unconfirmed'});
  await assert.rejects(f.create().recover(f.context), {code: 'package_request_pending'});
  assert.equal(f.ids(), 1); release(); await tick(); await tick();
  assert.equal(f.calls.filter(call => call.kind === 'create').length, 0);
  const restarted = f.create({timeoutMs: 1000}); assert.deepEqual(await restarted.recover(f.context), {kind: 'not_found', requestId: reference});
  await restarted.save(f.context, details()); assert.equal(f.ids(), 1); assert.equal(f.calls.filter(call => call.kind === 'create').length, 1);
});

test('input is captured before capability/storage awaits and authority overrides fail before storage', async () => {
  const f = packageRecoveryFixture(); let release; f.flags.capabilityGate = new Promise(resolve => release = resolve);
  const input = details(), pending = f.create().save(f.context, input); await tick();
  input.documents.push('IABS'); input.clientInfo.parties[0].name = 'Changed'; release(); await pending;
  const sent = f.calls.find(call => call.kind === 'create').input;
  assert.deepEqual(sent.documents, ['TXR-1507']); assert.equal(sent.clientInfo.parties[0].name, 'QA Buyer');
  const g = packageRecoveryFixture(); await assert.rejects(g.create().save(g.context, {...details(), requestId: reference})); assert.equal(g.calls.length, 0);
});

test('account changes do not expose stale results and references are isolated by owner', async () => {
  const f = packageRecoveryFixture(); f.flags.current = false;
  await assert.rejects(f.create().save(f.context, details()), {code: 'account_changed'}); assert.equal(f.calls.length, 0);
  f.flags.current = true; await f.create().save(f.context, details());
  const second = {userId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', isCurrent: () => true};
  assert.deepEqual(await f.create().recover(second), {kind: 'none'}); assert.equal(f.values.get(key), reference);
});

test('a session invalidated after server acceptance retains the UUID without exposing the saved client data', async () => {
  const f = packageRecoveryFixture();
  const recovery = f.create({createDraft: async (...args) => {const row = await f.adapters.createDraft(...args); f.flags.current = false; return row;}});
  await assert.rejects(recovery.save(f.context, details()), {code: 'account_changed'});
  assert.equal(f.values.get(key), reference); assert.equal(f.rows.size, 1);
  f.flags.current = true; assert.equal((await f.create().recover(f.context)).package.id, packageId);
  assert.equal(f.calls.filter(call => call.kind === 'create').length, 1);
});

test('an undefined or unreadable secure-store result is not treated as a missing reference', async () => {
  const f = packageRecoveryFixture();
  for (const getItem of [async () => undefined, async () => {throw Error('PRIVATE');}]) {
    const recovery = f.create({storage: {...f.storage, getItem}});
    await assert.rejects(recovery.save(f.context, details()), {code: 'package_reference_storage'});
    assert.equal(f.ids(), 0); assert.equal(f.calls.filter(call => call.kind === 'create').length, 0);
  }
});

test('acknowledgement requires a fresh owned row matching the visibly opened ID/version', async () => {
  const f = packageRecoveryFixture(), recovery = f.create(); await recovery.save(f.context, details());
  for (const changed of [{...acknowledgement, packageId: owner}, {...acknowledgement, expectedVersion: 2}, {...acknowledgement, expectedVersion: true}]) {
    await assert.rejects(recovery.acknowledge(f.context, changed), {code: 'package_save_unconfirmed'}); assert.equal(f.values.get(key), reference);
  }
  assert.equal(f.calls.filter(call => call.kind === 'remove').length, 0);
  assert.deepEqual(await recovery.acknowledge(f.context, acknowledgement), {id: packageId}); assert.equal(f.values.get(key), undefined);
  await assert.rejects(recovery.save(f.context, details()), {code: 'package_already_saved'}); assert.equal(f.ids(), 1);
});

test('cleanup failure blocks new saves and can be retried without making another package', async () => {
  const f = packageRecoveryFixture(), recovery = f.create(); await recovery.save(f.context, details()); f.flags.failDelete = true;
  await assert.rejects(recovery.acknowledge(f.context, acknowledgement), {code: 'package_reference_storage'});
  await assert.rejects(recovery.save(f.context, details()), {code: 'package_already_saved'});
  f.flags.failDelete = false; await recovery.acknowledge(f.context, acknowledgement);
  assert.equal(f.ids(), 1); assert.equal(f.calls.filter(call => call.kind === 'create').length, 1);
});

test('late successful deletion after a timeout cannot permit another save in the old flow', async () => {
  const f = packageRecoveryFixture({timeoutMs: 10}), recovery = f.create(); await recovery.save(f.context, details()); let release;
  f.flags.deleteGate = new Promise(resolve => release = resolve);
  await assert.rejects(recovery.acknowledge(f.context, acknowledgement), {code: 'package_save_unconfirmed'});
  await assert.rejects(recovery.save(f.context, details()), {code: 'package_request_pending'});
  release(); await tick(); await tick();
  await assert.rejects(recovery.save(f.context, details()), {code: 'package_already_saved'});
  assert.deepEqual(await recovery.acknowledge(f.context, acknowledgement), {id: packageId}); assert.equal(f.ids(), 1);
});

test('foreign/mismatched typed lookup data cannot be acknowledged, shown, or used to create another package', async () => {
  const f = packageRecoveryFixture(); f.values.set(key, reference);
  for (const change of [{ownerUserId: reference}, {requestId: owner}, {version: true}]) {
    const recovery = f.create({loadAttempt: async () => ({...packageRow(), ...change})});
    await assert.rejects(recovery.recover(f.context), {code: 'package_save_unconfirmed'});
    await assert.rejects(recovery.save(f.context, details()), {code: 'package_save_unconfirmed'});
  }
  assert.equal(f.calls.filter(call => call.kind === 'create').length, 0);
});
