import test from 'node:test';
import assert from 'node:assert/strict';
import {createStandaloneCreateRecovery} from '../src/data/standalone-create-recovery.mjs';
const owner = '11111111-1111-4111-8111-111111111111', reference = '22222222-2222-4222-8222-222222222222';
const id = '33333333-3333-4333-8333-333333333333', other = '44444444-4444-4444-8444-444444444444', version = '2026-12-09T20:00:00Z';
const codes = ['TXR-1507', 'TXR-1501', 'TXR-1101', 'TXR-1102', 'TXR-1506', 'TXR-1508'];
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture(code = codes[0]) {
  const values = new Map(), events = [], laneOwner = {}, flags = {current: true};
  const key = 'hof.test-create.' + owner + '.' + code; values.set(key, reference);
  let row = {id, userId: owner, formCode: code, version, creationFingerprint: 'a'.repeat(64)};
  const storage = {getItem: async key => values.get(key) ?? null, setItem: async (key, value) => values.set(key, value),
    removeItem: async key => {events.push('remove'); values.delete(key);}};
  const make = extra => createStandaloneCreateRecovery({storage, laneOwner, createRequestId: () => {throw Error('must not allocate');},
    identifier: (user, ref) => ref === reference ? id : other, fingerprintOf: row => row.creationFingerprint,
    formCodes: codes, keyPrefix: 'hof.test-create', errorPrefix: 'test', saveAgreement: async () => {throw Error('must not save');},
    loadAgreement: async () => {events.push('read'); return row;}, ...extra});
  const input = {userId: owner, formCode: code, agreementId: id, expectedVersion: version, isCurrent: () => flags.current};
  return {values, events, flags, key, input, storage, make, setRow: value => {row = value;}, get row() {return row;}};
}

test('confirmed visible source clears only its matching owned version across all six form codes', async () => {
  for (const code of codes) {
    const f = fixture(code), r = f.make();
    f.values.set('hof.test-delivery.' + owner + '.' + code, id);
    assert.deepEqual(await r.acknowledgeVisible(f.input), {acknowledged: true, id});
    assert.equal(f.values.has(f.key), false); assert.equal(f.values.size, 1);
    assert.deepEqual(await r.acknowledgeVisible(f.input), {acknowledged: false});
    await assert.rejects(r.save(f.input), {code: 'test_already_saved'}); assert.equal(f.events.filter(x => x === 'remove').length, 1);
  }
});

test('missing and unrelated create references remain untouched without looking up or deleting another source', async () => {
  for (const stored of [null, other]) {
    const f = fixture(); if (stored) f.values.set(f.key, stored); else f.values.delete(f.key);
    assert.deepEqual(await f.make().acknowledgeVisible(f.input), {acknowledged: false});
    assert.deepEqual(f.events, []); assert.equal(f.values.get(f.key) ?? null, stored);
  }
});

test('changed version, missing source, wrong owner/form and invalid creation proof cannot clear a reference', async () => {
  for (const mutate of [row => ({...row, version: 'changed'}), () => null, row => ({...row, userId: other}),
    row => ({...row, formCode: 'TXR-1501'}), row => ({...row, creationFingerprint: ''})]) {
    const f = fixture(); f.setRow(mutate(f.row));
    await assert.rejects(f.make().acknowledgeVisible(f.input)); assert.equal(f.values.get(f.key), reference); assert.equal(f.events.includes('remove'), false);
  }
});

test('failed removal or failed read-back never reports cleanup success and permits a deliberate check', async () => {
  const f = fixture(), remove = f.storage.removeItem; f.storage.removeItem = async () => {throw Error('PRIVATE');};
  const r = f.make(); await assert.rejects(r.acknowledgeVisible(f.input), {code: 'test_storage'}); assert.equal(f.values.get(f.key), reference);
  f.storage.removeItem = async () => {}; await assert.rejects(r.acknowledgeVisible(f.input), {code: 'test_storage'});
  f.storage.removeItem = remove; assert.equal((await r.acknowledgeVisible(f.input)).acknowledged, true);
});

test('account change, input mutation and a replaced reference during lookup cannot delete unrelated work', async () => {
  for (const changed of ['account', 'reference', 'input']) {
    const f = fixture(); let release; const gate = new Promise(resolve => {release = resolve;});
    const r = f.make({loadAgreement: async () => {await gate; return f.row;}}), input = {...f.input};
    const pending = r.acknowledgeVisible(input); await tick();
    if (changed === 'account') f.flags.current = false;
    if (changed === 'reference') f.values.set(f.key, other);
    if (changed === 'input') {input.agreementId = other; input.expectedVersion = 'changed';}
    release(); if (changed === 'input') assert.equal((await pending).id, id); else {await assert.rejects(pending); assert.equal(f.events.includes('remove'), false);}
  }
});

test('independent runtime storage wrappers share the same device lane through a timed-out removal', async () => {
  const f = fixture(); let release; const gate = new Promise(resolve => {release = resolve;});
  f.storage.removeItem = async key => {await gate; f.values.delete(key);};
  const a = f.make({timeoutMs: 10}), b = f.make({storage: {...f.storage}});
  const pending = a.acknowledgeVisible(f.input); await assert.rejects(pending, {code: 'test_unconfirmed'});
  await assert.rejects(b.recover(f.input), {code: 'test_pending'}); release(); await tick();
  assert.deepEqual(await b.recover(f.input), {kind: 'none'}); assert.equal(f.values.has(f.key), false);
});
