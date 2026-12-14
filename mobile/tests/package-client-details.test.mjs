import test from 'node:test';
import assert from 'node:assert/strict';
import {createPackageClientDetails} from '../src/packages/package-client-details.mjs';
import {projectValidatedPackageDetails} from '../src/api/custom-document-packages.mjs';
import {nativePackageRuntimeFixture} from './helpers/native-package-runtime-fixture.mjs';
import {owner, reference, packageId, packageRow, key, details} from './helpers/package-create-recovery-fixture.mjs';
export function detailsFixture() {
  const f = nativePackageRuntimeFixture(), session = f.session();
  const model = createPackageClientDetails({userId: owner, selection: {transaction: 'buyer', documents: ['TXR-1507']}, session});
  return {...f, session, model};
}
const enter = model => {model.changeClient(0, 'name', '  QA José Buyer  '); model.changeClient(0, 'email', ' QA@EXAMPLE.TEST ');};
const creates = f => f.requests.filter(row => row.action.startsWith('create_')).length;

test('server preflight normalizes client details without allocating a reference or saving; edit invalidates review', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); assert.equal(await m.save(), false);
  enter(m); assert.equal(await m.review(), true); const state = m.getSnapshot();
  assert.equal(state.phase, 'review'); assert.equal(state.validated.clientInfo.parties[0].name, 'QA José Buyer');
  assert.equal(state.validated.clientInfo.parties[0].email, 'qa@example.test'); assert.equal(state.validated.clientInfo.parties[0].role, 'buyer');
  assert.equal(f.ids(), 0); assert.equal(f.values.size, 0); assert.equal(creates(f), 0);
  assert.equal(m.changeClient(0, 'name', 'Cannot edit review'), false); m.edit();
  assert.equal(m.getSnapshot().validated, null); assert.equal(await m.save(), false);
});

test('shared Python validation rejects missing, malformed and duplicate parties with safe useful feedback', async () => {
  const f = detailsFixture(), m = f.model; await m.load();
  assert.equal(await m.review(), false); assert.match(m.getSnapshot().error, /name/i);
  enter(m); m.changeClient(0, 'email', 'bad'); assert.equal(await m.review(), false); assert.match(m.getSnapshot().error, /email/i);
  m.changeClient(0, 'email', 'qa@example.test'); m.setClientCount(2);
  m.changeClient(1, 'name', 'Other QA'); m.changeClient(1, 'email', 'QA@EXAMPLE.TEST');
  assert.equal(await m.review(), false); assert.match(m.getSnapshot().error, /different|unique/i);
  m.changeClient(1, 'email', 'second@example.test'); assert.equal(await m.review(), true);
  assert.equal(m.getSnapshot().validated.clientInfo.parties.length, 2); m.edit(); m.setClientCount(1);
  assert.equal(m.getSnapshot().details.clientInfo.parties.length, 1); assert.equal(f.ids(), 0); assert.equal(creates(f), 0);
});

test('complete Google address is preserved and review waits for selection; malformed and oversized values cannot replace it', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m);
  m.addressSelecting(true); assert.equal(await m.review(), false);
  const selection = {formattedAddress: '2 QA Road, Plano, TX 75024', components: []};
  assert.equal(m.chooseAddress(selection), true); assert.equal(m.getSnapshot().details.clientInfo.propertyAddress, selection.formattedAddress);
  for (const value of [{}, {...selection, formattedAddress: 'a'.repeat(401)}, {...selection, formattedAddress: 'QA\nRoad'}]) assert.equal(m.chooseAddress(value), false);
  assert.equal(m.getSnapshot().details.clientInfo.propertyAddress, selection.formattedAddress); assert.equal(await m.review(), true);
});

test('explicit save retains device reference until explicit owned-version handoff and prevents repeated creates', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m); await m.review(); assert.equal(await m.save(), true);
  assert.equal(m.getSnapshot().package.clientInfo.parties[0].name, 'QA José Buyer'); assert.equal(f.values.get(key), reference);
  assert.equal(await m.save(), false); assert.equal(creates(f), 1); let opened;
  assert.equal(await m.continue(row => {opened = row;}), true); assert.equal(opened.id, packageId); assert.equal(f.values.has(key), false);
  assert.equal(await m.continue(() => assert.fail()), false); assert.equal(creates(f), 1);
});

test('unconfirmed save hides repeat save, recovers the same package and never sends or creates a replacement', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m); await m.review();
  f.flags.lost = true; f.flags.failReadAfterWrite = true; assert.equal(await m.save(), false);
  assert.equal(m.getSnapshot().phase, 'blocked'); assert.equal(await m.save(), false); assert.equal(creates(f), 1);
  assert.equal(await m.load(), false); f.flags.failReadAfterWrite = false; assert.equal(await m.load(), true);
  assert.equal(m.getSnapshot().recovered, true); assert.equal(m.getSnapshot().package.id, packageId);
  assert.equal(f.ids(), 1); assert.equal(creates(f), 1); assert.equal(f.requests.some(row => /send|prepare/.test(row.action)), false);
});

test('a persisted but absent attempt preserves entered details and reuses the exact reference', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m); f.values.set(key, reference);
  assert.equal(await m.load(), true); assert.equal(m.getSnapshot().requestId, reference);
  assert.equal(m.getSnapshot().details.clientInfo.parties[0].name, '  QA José Buyer  ');
  await m.review(); assert.equal(await m.save(), true); assert.equal(f.ids(), 0); assert.equal(creates(f), 1);
});

test('recovering an earlier package shows its actual transaction and clients instead of the new selection', async () => {
  const f = detailsFixture(); f.values.set(key, reference);
  const row = {...packageRow(), transaction: 'tenant', documents: ['TXR-1501'], clientInfo: {parties: [{name: 'Earlier QA', email: 'earlier@example.test', role: 'tenant'}], propertyAddress: 'Original QA Road'}};
  f.rows.set(owner + ':' + reference, row); await f.model.load(); const state = f.model.getSnapshot();
  assert.equal(state.details.transaction, 'tenant'); assert.deepEqual(state.details.documents, ['TXR-1501']);
  assert.equal(state.details.clientInfo.parties[0].name, 'Earlier QA'); assert.equal(await f.model.save(), false); assert.equal(creates(f), 0);
});

test('changed version cannot clear recovery or open stale data; owned refresh allows current handoff', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m); await m.review(); await m.save();
  f.rows.get(owner + ':' + reference).version = 2; let opened = 0;
  assert.equal(await m.continue(() => opened++), false); assert.equal(opened, 0); assert.equal(f.values.get(key), reference);
  assert.equal(await m.continue(() => opened++), false); await m.load();
  assert.equal(m.getSnapshot().package.version, 2); assert.equal(await m.continue(() => opened++), true); assert.equal(opened, 1);
});

test('a failed next screen requires fresh owned read and can retry after the reference was already acknowledged', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m); await m.review(); await m.save();
  assert.equal(await m.continue(() => {throw Error('PRIVATE');}), false); assert.equal(f.values.has(key), false);
  assert.equal(m.getSnapshot().needsRefresh, true); await m.load(); assert.equal(await m.continue(() => {}), true);
  assert.doesNotMatch(m.getSnapshot().error, /PRIVATE/); assert.equal(creates(f), 1);
});

test('account changes and disposal suppress private snapshots, late results and all continuation effects', async () => {
  const f = detailsFixture(); await f.model.load(); enter(f.model); f.flags.current = false;
  assert.equal(f.model.getSnapshot().details, null); assert.equal(await f.model.save(), false); assert.equal(await f.model.review(), false);
  const g = detailsFixture(); let release; const pending = new Promise(resolve => release = resolve);
  const session = {...g.session, validateDetails: async input => {await pending; return g.session.validateDetails(input);}};
  const m = createPackageClientDetails({userId: owner, selection: details(), session}); await m.load(); enter(m);
  const work = m.review(); m.dispose(); release(); assert.equal(await work, false); assert.equal(m.getSnapshot().details, null);
  assert.equal(g.values.size, 0);
});

test('preflight projection rejects mismatched transaction/document order and strips extra private response fields', async () => {
  const f = detailsFixture(), input = details(), valid = await f.session.validateDetails(input);
  assert.equal(projectValidatedPackageDetails({...valid, private: 'PRIVATE'}, input).private, undefined);
  for (const bad of [{...valid, saved: true}, {...valid, sent: true}, {...valid, selection: {...valid.selection, transaction: 'seller'}}, {...valid, selection: {...valid.selection, documents: ['IABS']}}]) assert.throws(() => projectValidatedPackageDetails(bad, input));
});

test('saved client corrections use the same package and reference with a fresh review and version', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m); await m.review(); await m.save();
  assert.equal(m.editSaved(), true); assert.equal(await m.save(), false); m.changeClient(0, 'name', 'Corrected QA Buyer');
  assert.equal(m.hasUnsavedDetails(), true); await m.review(); assert.equal(await m.save(), true);
  assert.equal(m.getSnapshot().package.clientInfo.parties[0].name, 'Corrected QA Buyer'); assert.equal(m.getSnapshot().package.version, 2);
  assert.equal(m.getSnapshot().package.id, packageId); assert.equal(f.values.get(key), reference); assert.equal(f.ids(), 1); assert.equal(creates(f), 1);
  assert.equal(f.requests.filter(row => row.action.startsWith('update_')).length, 1); assert.equal(m.hasUnsavedDetails(), false);
});

test('unknown update cannot repeat; explicit refresh displays the accepted change and allows current handoff', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m); await m.review(); await m.save();
  m.editSaved(); m.changeClient(0, 'name', 'Corrected QA Buyer'); await m.review(); f.flags.lost = true;
  assert.equal(await m.save(), false); assert.equal(m.getSnapshot().phase, 'blocked'); assert.equal(await m.save(), false);
  assert.equal(m.editSaved(), false); f.flags.lost = false; await m.load(); assert.equal(m.getSnapshot().package.version, 2);
  assert.equal(m.getSnapshot().details.clientInfo.parties[0].name, 'Corrected QA Buyer'); assert.equal(await m.continue(() => {}), true);
  assert.equal(f.requests.filter(row => row.action.startsWith('update_')).length, 1); assert.equal(creates(f), 1);
});

test('reserved and signed packets expose no editing; racing reservation cannot be replaced by client corrections', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m); await m.review(); await m.save();
  m.editSaved(); m.changeClient(0, 'name', 'Correction'); await m.review(); f.rows.get(owner + ':' + reference).deliveryReserved = true;
  assert.equal(await m.save(), false); await m.load(); assert.equal(m.canEditSaved(), false); assert.equal(m.editSaved(), false);
  assert.notEqual(m.getSnapshot().details.clientInfo.parties[0].name, 'Correction');
  assert.equal(f.rows.get(owner + ':' + reference).version, 1); assert.equal(creates(f), 1);
});

test('rejected package destination requires refresh and keeps the actual saved package without a second create', async () => {
  const f = detailsFixture(), m = f.model; await m.load(); enter(m); await m.review(); await m.save();
  assert.equal(await m.continue(() => false), false); assert.equal(m.getSnapshot().continued, false); assert.equal(m.getSnapshot().needsRefresh, true);
  await m.load(); assert.equal(await m.continue(() => true), true); assert.equal(creates(f), 1);
});
