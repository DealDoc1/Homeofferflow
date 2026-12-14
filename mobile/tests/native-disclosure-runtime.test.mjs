import test from 'node:test';
import assert from 'node:assert/strict';
import {disclosureRuntimeFixture, id, owner, sourceId, requestId, waterId} from './helpers/disclosure-runtime-fixture.mjs';
import {createNativeDisclosureRuntime, disclosureInterviewReceipt} from '../src/disclosure/native-disclosure-runtime.mjs';
const settle = () => new Promise(resolve => setImmediate(resolve));

test('requires a recovery read before opening a native disclosure interview', async () => {
  const f = disclosureRuntimeFixture(), s = f.session(); await s.loadSources(); assert.throws(() => s.createInterview(), {code: 'disclosure_recovery_required'});
  assert.equal((await s.recover()).kind, 'none'); const model = s.createInterview(); assert.equal(model, s.createInterview()); assert.equal(model.userId, owner);
  assert.equal(s.createAddressLookup().marker, 'Google address adapter'); assert.equal(s.createAddressLookup(), s.createAddressLookup()); s.dispose();
});
test('actual model/SDK save persists only owner UUID and returns matching typed interview receipt', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); model.set('includeWaterRights', true); model.set('water.water_wells_known', 'Y');
  const saved = await s.save(model.collect()); assert.equal(saved.draft.id, id); assert.equal(saved.agreement.id, id); assert.deepEqual(saved.agreement.clientNames, ['QA José 李']);
  assert.equal(saved.draft.intake.waterSourceId, waterId); assert.equal(saved.draft.waterSourceRevision, 'qa-water');
  assert.deepEqual(f.writes, [{key: `hof.disclosure-create.${owner}.TREC-55-1`, value: requestId}]);
  assert.equal(f.ids(), 1); assert.equal(f.creates(), 1); assert.equal(f.records.size, 1); assert.equal(f.values.size, 1);
  assert.throws(() => s.createInterview(), {code: 'disclosure_recovery_required'}); await assert.rejects(s.save(model.collect()), {code: 'disclosure_recovery_required'});
  assert.equal('creationFingerprint' in saved.agreement, false); assert.equal('documentId' in saved.agreement, false); s.dispose();
});
test('lost create reply forces read recovery and never repeats create even across runtime/session restart', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); f.flags.lost = true;
  await assert.rejects(s.save(model.collect()), {code: 'disclosure_unconfirmed'});
  await assert.rejects(s.save(model.collect()), {code: 'disclosure_recovery_required'}); s.dispose();
  const other = createNativeDisclosureRuntime(f.config).createSession({userId: owner, isCurrent: () => f.flags.current});
  const recovered = await other.recover(); assert.equal(recovered.draft.id, id); assert.equal(recovered.requestId, requestId); assert.equal(f.creates(), 1); assert.equal(f.ids(), 1);
  assert.throws(() => other.createInterview(), {code: 'disclosure_recovery_required'}); other.dispose();
});
test('confirmed absent save retries the same stored reference rather than generating another UUID', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); f.flags.lost = true; await assert.rejects(s.save(model.collect()));
  f.records.clear(); assert.equal((await s.recover()).kind, 'not_found'); f.flags.lost = false;
  assert.equal((await s.save(model.collect())).draft.id, id); assert.equal(f.ids(), 1); assert.equal(f.values.size, 1); s.dispose();
});
test('storage failure and mismatched durable readback stop before network create', async () => {
  for (const flag of ['storageFail', 'wrongStored']) {
    const f = disclosureRuntimeFixture(), {s, model} = await f.open(); f.flags[flag] = true;
    await assert.rejects(s.save(model.collect()), {code: 'disclosure_storage'}); assert.equal(f.creates(), 0); s.dispose();
  }
});
test('corrupt stored reference cannot be replaced or erased to start a new draft', async () => {
  const f = disclosureRuntimeFixture(); f.values.set(`hof.disclosure-create.${owner}.TREC-55-1`, 'PRIVATE malformed');
  const s = f.session(); await assert.rejects(s.recover(), e => e.code === 'disclosure_storage' && !e.message.includes('PRIVATE'));
  assert.throws(() => s.createInterview()); assert.equal(f.writes.length, 0); assert.equal(f.creates(), 0); s.dispose();
});
test('account changes before write or during provider response cannot expose saved data', async () => {
  let f = disclosureRuntimeFixture(), opened = await f.open(); f.flags.current = false; assert.throws(() => opened.s.save(opened.model.collect()), {code: 'account_changed'}); assert.equal(f.creates(), 0); opened.s.dispose();
  f = disclosureRuntimeFixture(); const fetchImpl = f.config.apiOptions.fetchImpl;
  f.config.apiOptions.fetchImpl = async (...args) => {const response = await fetchImpl(...args); if (JSON.parse(args[1].body || 'null')?.action.startsWith('create_')) f.flags.current = false; return response;};
  const s = createNativeDisclosureRuntime(f.config).createSession({userId: owner, isCurrent: () => f.flags.current}); await s.loadSources(); await s.recover(); const model = s.createInterview(); model.set('propertyAddress', '2 Fictional QA Road'); model.set('sellerOne', 'QA');
  await assert.rejects(s.save(model.collect()), {code: 'account_changed'}); assert.equal(f.values.size, 1); s.dispose();
});
test('source changes stop before create and owned recovery survives a retired source catalog', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); f.flags.sourceRevision = 'new';
  await assert.rejects(s.save(model.collect()), {code: 'disclosure_source_changed'}); assert.equal(f.creates(), 0);
  f.flags.sourceRevision = 'qa-main'; await s.save(model.collect()); s.dispose(); f.flags.retired = true;
  const again = f.session(); assert.deepEqual(await again.loadSources(), []); assert.equal((await again.recover()).draft.id, id); again.dispose();
});
test('parallel saves and other sessions share one durable-reference lane', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); let release;
  const get = f.store.getItemAsync; f.store.getItemAsync = async (...args) => {await new Promise(resolve => release = resolve); return get(...args);};
  const saving = s.save(model.collect()); await settle();
  const second = f.session(); await assert.rejects(second.recover(), {code: 'disclosure_pending'});
  await assert.rejects(s.save(model.collect()), {code: 'disclosure_recovery_required'});
  f.store.getItemAsync = get; release(); await saving; assert.equal(f.creates(), 1); second.dispose(); s.dispose();
});
test('noncancellable storage retains the lane after timeout and late completion cannot start create', async () => {
  const f = disclosureRuntimeFixture({timeoutMs: 10}), {s, model} = await f.open(); let release;
  const set = f.store.setItemAsync; f.store.setItemAsync = async (...args) => {await new Promise(resolve => release = resolve); return set(...args);};
  await assert.rejects(s.save(model.collect()), {code: 'disclosure_unconfirmed'});
  const next = f.session(); await assert.rejects(next.recover(), {code: 'disclosure_pending'});
  release(); await settle(); await settle(); assert.equal(f.creates(), 0); assert.equal(f.values.size, 1);
  assert.equal((await next.recover()).kind, 'not_found'); assert.equal(f.ids(), 1); next.dispose(); s.dispose();
});
test('disposing while storage is pending stops a late create but preserves its stored UUID', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); let release;
  const set = f.store.setItemAsync; f.store.setItemAsync = async (...args) => {await new Promise(resolve => release = resolve); return set(...args);};
  const work = s.save(model.collect()); await settle(); s.dispose(); release(); await assert.rejects(work, {code: 'account_changed'});
  assert.equal(f.creates(), 0); assert.equal(f.values.size, 1); assert.throws(() => model.getValues());
});
test('no caller authority, inactive water data, or unsupported store adapter can reach creation', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open();
  for (const changes of [{sellerReviewAttested: true}, {includeWaterRights: 'yes'}, {waterRightsData: {notes: 'inactive'}}]) {
    await assert.rejects(s.save({...model.collect(), ...changes}), {code: 'disclosure_answers_invalid'});
  }
  assert.equal(f.creates(), 0); assert.equal(f.values.size, 0);
  assert.throws(() => createNativeDisclosureRuntime({...f.config, secureStore: {...f.store, WHEN_UNLOCKED_THIS_DEVICE_ONLY: undefined}})); s.dispose();
});
test('opening an owned existing draft preserves read-only state and omits provider and private details', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); await s.save(model.collect()); s.dispose();
  const record = f.records.get(id); record.status = 'signed'; record.editable = false; record.providerSecret = 'PRIVATE';
  const next = f.session(), saved = await next.openSavedDisclosure(id); assert.equal(saved.requestId, null); assert.equal(saved.draft.editable, false); assert.equal(saved.agreement.status, 'signed');
  assert.equal(JSON.stringify(saved).includes('PRIVATE'), false); assert.equal(f.creates(), 1); next.dispose();
});
test('receipt projection defends owner/source types and never treats a draft as a signature receipt', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); const {draft} = await s.save(model.collect());
  assert.throws(() => disclosureInterviewReceipt(draft, {userId: sourceId, draftId: id, requestId}));
  const value = disclosureInterviewReceipt(draft, {userId: owner, draftId: id, requestId}); assert.equal('signwell' in value, false); assert.equal('documentId' in value.agreement, false);
  value.draft.intake.sellerNames[0] = 'Changed'; assert.equal(draft.intake.sellerNames[0], 'QA José 李'); s.dispose();
});

test('a different signed-in owner has a separate recovery key and cannot reopen the first owner draft', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); await s.save(model.collect()); s.dispose();
  f.flags.authOwner = sourceId;
  const other = f.runtime.createSession({userId: sourceId, isCurrent: () => true});
  assert.equal((await other.recover()).kind, 'none'); await assert.rejects(other.openSavedDisclosure(id), {code: 'disclosure_unconfirmed'});
  assert.equal(f.values.size, 1); assert.equal(f.writes.length, 1); assert.equal(f.creates(), 1); other.dispose();
});
test('a failed fresh recovery invalidates earlier permission to save until a confirmed read succeeds', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); const get = f.store.getItemAsync;
  f.store.getItemAsync = async () => {throw Error('PRIVATE storage error');};
  await assert.rejects(s.recover(), {code: 'disclosure_storage'}); await assert.rejects(s.save(model.collect()), {code: 'disclosure_recovery_required'});
  f.store.getItemAsync = get; assert.equal((await s.recover()).kind, 'none'); await s.save(model.collect()); assert.equal(f.creates(), 1); s.dispose();
});
test('owned history lists saved summaries and reopens the exact draft without clearing or creating', async () => {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); assert.deepEqual(await s.loadHistory(), {items: [], nextCursor: null});
  await s.save(model.collect()); const page = await s.loadHistory(); assert.equal(page.items[0].id, id); assert.equal('intake' in page.items[0], false);
  const opened = await s.openSavedDisclosure(page.items[0].id); assert.equal(opened.draft.id, id); assert.equal(f.creates(), 1); assert.equal(f.values.size, 1); s.dispose();
});
