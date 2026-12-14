import test from 'node:test';
import assert from 'node:assert/strict';
import {copyDisclosureIntake, disclosureDraftId, loadDisclosureDraft, saveDisclosureDraft, projectDisclosureDraft, loadDisclosureSources} from '../src/api/disclosure-drafts.mjs';
import {owner, sourceId, requestId, uuidV5} from './helpers/representation-fixtures.mjs';
const id = disclosureDraftId(owner, requestId, uuidV5);
const input = () => ({requestId, expectedSourceRevision: 'qa-main', expectedWaterSourceRevision: null, intake: {
  formCode: 'TREC-55-1', disclosureSourceId: sourceId, waterSourceId: null, listingWorkspaceId: null,
  propertyAddress: '2 Fictional QA Road', sellerNames: ['José QA 李'], buyerNames: [], responseData: {range: 'Y', notes: 'QA facts'}, waterRightsData: {}}});
function fixture() {
  const calls = [], flags = {lost: false, current: true, saved: false, code: 200}; let authOwner = owner;
  const row = {id, userId: owner, intake: input().intake, sourceRevision: 'qa-main', waterSourceRevision: null,
    status: 'draft', version: '2026-12-09T20:00:00Z', editable: true};
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: authOwner}}}})}};
  const options = {uuidV5, isCurrent: () => flags.current, fetchImpl: async (url, init) => {
    assert.equal(new URL(url).origin, 'https://www.homeofferflow.com'); assert.equal(new URL(url).pathname, '/api/admin-dashboard'); assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'error');
    if (!init.body) return Response.json({nativeDisclosureDraftVersion: flags.version ?? 1, sources: [{id: sourceId, form_code: 'TREC-55-1', source_revision: flags.revision ?? 'qa-main', status: 'approved', authorization_attested: true}]});
    const body = JSON.parse(init.body); calls.push(body);
    if (body.action.startsWith('create_')) {flags.saved = true; if (flags.lost) throw Error('PRIVATE');}
    return Response.json({nativeDisclosureDraftVersion: 1, workflowActivated: false, draft: flags.saved ? row : null}, {status: flags.code});
  }};
  return {client, options, row, flags, calls, setOwner: value => authOwner = value};
}
test('owned disclosure saves and reads safe typed copy without activation or authority fields', async () => {
  const f = fixture(); const result = await saveDisclosureDraft(f.client, owner, input(), f.options);
  assert.equal(result.id, id); assert.deepEqual(result.intake, input().intake); result.intake.responseData.notes = 'changed';
  assert.equal(f.row.intake.responseData.notes, 'QA facts'); assert.deepEqual(await loadDisclosureDraft(f.client, owner, id, f.options), f.row);
  assert.equal(f.calls.filter(body => body.action.startsWith('create_')).length, 1);
});
test('lost create response reports uncertainty then recovers by read without another POST create', async () => {
  const f = fixture(); f.flags.lost = true;
  await assert.rejects(saveDisclosureDraft(f.client, owner, input(), f.options), e => e.code === 'disclosure_unconfirmed' && !e.message.includes('PRIVATE'));
  assert.equal((await loadDisclosureDraft(f.client, owner, id, f.options)).id, id);
  assert.equal(f.calls.filter(body => body.action.startsWith('create_')).length, 1);
});
test('bad identity, authority fields, private journal and nested answers stop before transport', async () => {
  for (const change of [{requestId: 'bad'}, {userId: owner}, {expectedWaterSourceRevision: 'unexpected'},
    {intake: {...input().intake, sellerReviewAttested: true}}, {intake: {...input().intake, sellerNames: [42]}},
    {intake: {...input().intake, responseData: {_hof_signature_delivery: {}}}},
    {intake: {...input().intake, responseData: {range: {nested: true}}}}]) {
    const f = fixture(); await assert.rejects(saveDisclosureDraft(f.client, owner, {...input(), ...change}, f.options)); assert.equal(f.calls.length, 0);
  }
});
test('account switch before request or while receiving discards any saved data', async () => {
  let f = fixture(); f.setOwner(sourceId); await assert.rejects(saveDisclosureDraft(f.client, owner, input(), f.options), {code: 'account_changed'}); assert.equal(f.calls.length, 0);
  f = fixture(); const fetchImpl = f.options.fetchImpl;
  f.options.fetchImpl = async (...args) => {const value = await fetchImpl(...args); f.flags.current = false; return value;};
  await assert.rejects(saveDisclosureDraft(f.client, owner, input(), f.options), {code: 'account_changed'});
});
test('read handles absent draft and rejects foreign, malformed or inconsistent payloads', async () => {
  const f = fixture(); assert.equal(await loadDisclosureDraft(f.client, owner, id, f.options), null);
  for (const change of [{userId: sourceId}, {id: sourceId}, {version: 'bad'}, {status: 'signed', editable: true},
    {sourceRevision: ''}, {waterSourceRevision: 'unexpected'}, {intake: {...input().intake, responseData: {_private: 'PRIVATE'}}}]) {
    assert.throws(() => projectDisclosureDraft({...f.row, ...change}, {userId: owner, draftId: id}));
  }
});
test('changed content in an otherwise owned success cannot be accepted', async () => {
  const f = fixture(); f.row.intake.propertyAddress = 'Different Fictional QA Road';
  await assert.rejects(saveDisclosureDraft(f.client, owner, input(), f.options), {code: 'disclosure_unconfirmed'});
});
test('conflicts and unavailable replies keep safe actionable error semantics', async () => {
  for (const [code, expected] of [[409, 'disclosure_reference_conflict'], [503, 'disclosure_unconfirmed'], [401, 'session_expired']]) {
    const f = fixture(); f.flags.code = code;
    await assert.rejects(saveDisclosureDraft(f.client, owner, input(), f.options), {code: expected});
  }
});
test('water answers, Unicode and legacy list/scalar values copy without coercion', () => {
  const value = input().intake; value.waterSourceId = requestId; value.waterRightsData = {well_ownership: 'other', notes: '李'};
  value.responseData.item_legacy = ['Y', 'U']; value.responseData.question_legacy = false;
  const copy = copyDisclosureIntake(value); assert.deepEqual(copy, value); copy.responseData.item_legacy.push('N'); assert.equal(value.responseData.item_legacy.length, 2);
  assert.throws(() => copyDisclosureIntake({...value, responseData: {notes: '李'.repeat(100000)}}));
});
test('request deadline aborts a stuck transport with no automatic retry', async () => {
  const f = fixture(); let count = 0;
  await assert.rejects(saveDisclosureDraft(f.client, owner, input(), {...f.options, timeoutMs: 10, fetchImpl: () => {count++; return new Promise(() => {});}}), {code: 'disclosure_unconfirmed'});
  assert.equal(count, 1);
});

test('version and approved source changes prevent any create before negotiation succeeds', async () => {
  for (const flags of [{version: 2}, {version: true}, {revision: 'changed'}]) {
    const f = fixture(); Object.assign(f.flags, flags);
    await assert.rejects(saveDisclosureDraft(f.client, owner, input(), f.options)); assert.equal(f.calls.length, 0);
  }
  const f = fixture(); assert.deepEqual(await loadDisclosureSources(f.client, owner, f.options), [{id: sourceId, formCode: 'TREC-55-1', revision: 'qa-main'}]);
});
