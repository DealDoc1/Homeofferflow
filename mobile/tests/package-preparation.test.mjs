import test from 'node:test';
import assert from 'node:assert/strict';
import {packagePreparationFixture, sourceId} from './helpers/native-package-preparation-fixture.mjs';
import {preparedSourceKey} from '../src/packages/package-preparation.mjs';
import {owner, packageId} from './helpers/package-create-recovery-fixture.mjs';
import {projectNativePackagePreparation} from '../src/api/custom-document-packages.mjs';
const key = 'agreement:' + sourceId;

test('native preparation uses actual Python inventory/compatibility and keeps bundled document contents', async () => {
  const f = await packagePreparationFixture(), m = f.model; assert.equal(await m.load(), true);
  assert.deepEqual(m.getSnapshot().candidates[0].documentCodes, ['TXR-1507', 'TXR-1506']);
  assert.equal(await m.review(), false); assert.equal(m.toggle(key), true); assert.equal(await m.review(), true);
  const state = m.getSnapshot(); assert.equal(state.phase, 'review'); assert.equal(state.validated.sent, false);
  assert.deepEqual(state.validated.agreementIds, [sourceId]); assert.deepEqual(state.validated.disclosureIds, []);
  assert.equal(f.requests.filter(row => /create_|update_|send_|prepare_/.test(row.action)).length, 1);
});
test('missing/duplicate bundled content is rejected by shared rules, then choice changes can recover', async () => {
  const f = await packagePreparationFixture(), m = f.model; f.candidates[0].documentCodes = ['TXR-1507']; await m.load(); m.toggle(key);
  assert.equal(await m.review(), false); assert.match(m.getSnapshot().error, /every selected document/);
  f.candidates.push({...f.candidates[0], id: packageId, formCode: 'TXR-1506', documentCodes: ['TXR-1506']}); await m.load(); m.toggle('agreement:' + packageId);
  assert.equal(await m.review(), true); m.edit(); assert.equal(m.getSnapshot().validated, null);
  f.candidates[0].documentCodes.push('TXR-1506'); await m.load();
  assert.equal(await m.review(), false); assert.match(m.getSnapshot().error, /without duplicates/);
});
test('foreign signing reservations cannot be chosen and a changed source loses its old selection on refresh', async () => {
  const f = await packagePreparationFixture(), m = f.model; await m.load(); m.toggle(key);
  f.candidates[0].updatedAt = '2026-12-09T20:01:00Z'; await m.load(); assert.deepEqual(m.getSnapshot().selected, []);
  assert.match(m.getSnapshot().message, /changed/); m.toggle(key); f.candidates[0].signingAvailability = 'other_request'; await m.load();
  assert.equal(m.toggle(key), false); assert.deepEqual(m.getSnapshot().selected, []);
});
test('refresh loads actual owned version and blocks preparing on delivery reservation or closed package', async () => {
  const f = await packagePreparationFixture(), m = f.model; f.row().version = 2; await m.load(); assert.equal(m.getSnapshot().package.version, 2);
  f.row().deliveryReserved = true; await m.load(); assert.equal(m.getSnapshot().canPrepare, false); assert.equal(m.toggle(key), false);
  assert.equal(await m.prepare('TXR-1507', () => assert.fail()), false);
});
test('unconfirmed reads/compatibility fail closed, while refresh recovers the same package without writes', async () => {
  const f = await packagePreparationFixture(), m = f.model; f.flags.preparationFail = true; assert.equal(await m.load(), false);
  assert.equal(m.getSnapshot().phase, 'error'); assert.deepEqual(m.getSnapshot().candidates, []); f.flags.preparationFail = false;
  await m.load(); m.toggle(key); f.flags.preparationFail = true; assert.equal(await m.review(), false);
  assert.equal(m.getSnapshot().phase, 'error'); assert.equal(await m.review(), false); assert.doesNotMatch(m.getSnapshot().error, /PRIVATE/);
  f.flags.preparationFail = false; await m.load(); assert.equal(f.rows.size, 1); assert.equal(f.ids(), 1);
});
test('explicit form opener receives saved package clients and only a selected code; no IABS interview or browser action', async () => {
  const f = await packagePreparationFixture(), m = f.model; await m.load(); let received;
  assert.equal(await m.prepare('TXR-1507', value => received = value), true); assert.equal(received.package.id, packageId);
  assert.equal(received.package.clientInfo.parties[0].name, 'QA Buyer'); assert.equal(received.documentCode, 'TXR-1507');
  for (const code of ['IABS', 'TXR-1101', 'unknown']) assert.equal(await m.prepare(code, () => assert.fail()), false);
  assert.equal(await m.prepare('TXR-1507', () => {throw Error('PRIVATE');}), false); assert.doesNotMatch(m.getSnapshot().error, /PRIVATE/);
});
test('compatible receipt is a review handoff only and failed next screen requires refresh', async () => {
  const f = await packagePreparationFixture(), m = f.model; await m.load(); m.toggle(key); await m.review(); let received;
  assert.equal(await m.continue(value => {received = value; throw Error('PRIVATE');}), false);
  assert.equal(received.selection.sent, false); assert.equal(received.package.id, packageId); assert.equal(m.getSnapshot().phase, 'error');
  assert.equal(await m.continue(() => assert.fail()), false); await m.load(); await m.review(); assert.equal(await m.continue(() => {}), true);
  assert.equal(await m.continue(() => assert.fail()), false);
});
test('typed projection strips private metadata and rejects tampered owner, version, inventory, codes or names', async () => {
  const f = await packagePreparationFixture(), body = {action: 'get_native_document_package_preparation', nativePackageDraftVersion: 1, packageId, expectedVersion: 1};
  const raw = await (await f.apiOptions.fetchImpl('', {body: JSON.stringify(body)})).json();
  const context = {userId: owner, packageId, expectedVersion: 1};
  assert.equal(projectNativePackagePreparation({...raw, PRIVATE: 'PRIVATE'}, context).PRIVATE, undefined);
  for (const patch of [{nativePackagePreparationVersion: 2}, {package: {...raw.package, ownerUserId: sourceId}},
    {package: {...raw.package, version: 2}}, {candidates: [...raw.candidates, ...raw.candidates]},
    {candidates: [{...raw.candidates[0], clientNames: ['Other QA']}]}, {candidates: [{...raw.candidates[0], documentCodes: ['TXR-1101']}]},
    {documents: []}, {canPrepare: false}]) assert.throws(() => projectNativePackagePreparation({...raw, ...patch}, context));
});
test('account changes/disposal cannot expose private preparation or execute stale form/review callbacks', async () => {
  const f = await packagePreparationFixture(), m = f.model; await m.load(); f.flags.current = false;
  assert.equal(m.getSnapshot().package, null); assert.equal(m.toggle(key), false); assert.equal(await m.prepare('TXR-1507', () => assert.fail()), false);
  m.dispose(); assert.equal(m.getSnapshot().package, null); assert.equal(preparedSourceKey(f.candidates[0]), key);
});

test('late compatibility replies after disposal cannot publish a review or navigate', async () => {
  const f = await packagePreparationFixture(), m = f.model; await m.load(); m.toggle(key);
  const original = f.apiOptions.fetchImpl; let release;
  const wait = new Promise(resolve => release = resolve);
  f.apiOptions.fetchImpl = async (...args) => {await wait; return original(...args);};
  const work = m.review(); m.dispose(); release(); assert.equal(await work, false); assert.equal(m.getSnapshot().package, null);
});
