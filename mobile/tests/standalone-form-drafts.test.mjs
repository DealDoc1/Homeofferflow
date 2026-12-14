import test from 'node:test';
import assert from 'node:assert/strict';
import {buildStandaloneCreate, copyStandaloneAnswers, loadStandaloneCatalog, loadStandaloneDraft, projectStandaloneDraft, saveStandaloneDraft} from '../src/api/standalone-form-drafts.mjs';
import {standaloneDraftId} from '../src/data/standalone-draft-id.mjs';
import {owner, sourceId, requestId, uuidV5} from './helpers/representation-fixtures.mjs';
const id = standaloneDraftId(owner, requestId, uuidV5);
const answers = code => code === 'TXR-1506' ? {clientNames: ['QA José 李'], consumerRole: 'buyer', additionalNotice: '', noticeAcknowledgment: true, signerPlan: 'consumers_and_associate'}
  : {clientNames: ['QA José 李'], propertyAddress: '2 Fictional QA Road', otherBrokerAgreement: ['no'], unrepresentedAcknowledgment: true, signerPlan: 'associate_and_clients'};
const input = (code = 'TXR-1506') => ({formCode: code, sourceId, sourceRevision: 'revision-qa', requestId, answers: answers(code)});
function fixture(code = 'TXR-1506') {
  const requests = [], flags = {version: 1, saved: false, lost: false, status: 200, current: true}; let authOwner = owner;
  const source = {id: sourceId, form_code: code, source_revision: 'revision-qa', status: 'approved', authorization_attested: true, storage_path: 'PRIVATE'};
  const row = {id, userId: owner, formCode: code, sourceId, sourceRevision: 'revision-qa', clientNames: answers(code).clientNames,
    answers: Object.fromEntries(Object.entries(answers(code)).filter(([key]) => key !== 'clientNames')), version: '2026-12-09T20:00:00Z',
    status: 'draft', signingStatus: null, documentId: null, creationFingerprint: 'a'.repeat(64), deliveryReserved: false};
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: authOwner}}}})}};
  const options = {uuidV5, isCurrent: () => flags.current, fetchImpl: async (url, init) => {
    assert.equal(new URL(url).origin, 'https://www.homeofferflow.com'); assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'error');
    const body = init.body ? JSON.parse(init.body) : null; requests.push({url, body});
    if (!body) return Response.json({nativeStandaloneDraftVersion: flags.version, sources: [source]});
    if (body.action === 'create_native_standalone_draft') {flags.saved = true; if (flags.lost) throw Error('PRIVATE');}
    return Response.json({nativeStandaloneDraftVersion: flags.version, agreement: flags.saved ? row : null}, {status: flags.status});
  }};
  return {client, options, requests, flags, source, row, setOwner: value => authOwner = value};
}
const creates = f => f.requests.filter(row => row.body?.action.startsWith('create_')).length;

test('both consumer form DTOs reject caller authority and keep each acknowledgement explicit', () => {
  for (const code of ['TXR-1506', 'TXR-1508']) {
    const body = buildStandaloneCreate(input(code)); assert.equal(body.action, 'create_native_standalone_draft'); assert.equal(body.nativeStandaloneDraftVersion, 1);
    assert.equal(body.answers[code === 'TXR-1506' ? 'noticeAcknowledgment' : 'unrepresentedAcknowledgment'], true);
    for (const patch of [{userId: owner}, {agreementId: id}, {sourceRevision: ''}, {requestId: 'bad'},
      {answers: {...answers(code), providerId: 'PRIVATE'}}, {answers: {...answers(code), clientNames: ['QA'], profileDocuments: {}}}]) assert.throws(() => buildStandaloneCreate({...input(code), ...patch}));
    const explicit = {...answers(code), [code === 'TXR-1506' ? 'noticeAcknowledgment' : 'unrepresentedAcknowledgment']: false};
    assert.equal(copyStandaloneAnswers(code, explicit)[code === 'TXR-1506' ? 'noticeAcknowledgment' : 'unrepresentedAcknowledgment'], false);
  }
});

test('both native clients negotiate current sources, save to deterministic owner/request IDs and return typed owned data', async () => {
  for (const code of ['TXR-1506', 'TXR-1508']) {
    const f = fixture(code); assert.deepEqual(await loadStandaloneCatalog(f.client, owner, f.options), [{id: sourceId, formCode: code, revision: 'revision-qa'}]);
    const result = await saveStandaloneDraft(f.client, owner, input(code), f.options); assert.equal(result.id, id); assert.equal(result.formCode, code);
    assert.equal(creates(f), 1); assert.equal((await loadStandaloneDraft(f.client, owner, id, f.options)).id, id);
    assert.equal(JSON.stringify(result).includes('PRIVATE'), false);
  }
});

test('unsupported versions and changed source stop before any mutation', async () => {
  for (const value of [undefined, 0, 2, true]) {
    const f = fixture(); f.flags.version = value;
    await assert.rejects(saveStandaloneDraft(f.client, owner, input(), f.options), {code: 'standalone_server_version'}); assert.equal(creates(f), 0);
  }
  const f = fixture(); f.source.source_revision = 'changed';
  await assert.rejects(saveStandaloneDraft(f.client, owner, input(), f.options), {code: 'standalone_source_changed'}); assert.equal(creates(f), 0);
});

test('input is captured before source reads; caller mutation cannot alter the submitted names or acknowledgement', async () => {
  const f = fixture(), value = input(), original = f.options.fetchImpl;
  await saveStandaloneDraft(f.client, owner, value, {...f.options, fetchImpl: (...args) => {
    value.answers.clientNames[0] = 'Changed'; value.answers.noticeAcknowledgment = false; return original(...args);
  }});
  const body = f.requests.find(row => row.body?.action.startsWith('create_')).body;
  assert.equal(body.clientNames[0], 'QA José 李'); assert.equal(body.answers.noticeAcknowledgment, true);
});

test('lost and delayed save responses never repeat POST; explicit owned read recovers the accepted document', async () => {
  const f = fixture(); f.flags.lost = true;
  await assert.rejects(saveStandaloneDraft(f.client, owner, input(), f.options), {code: 'standalone_unconfirmed'});
  f.flags.lost = false; assert.equal((await loadStandaloneDraft(f.client, owner, id, f.options)).id, id); assert.equal(creates(f), 1);
  const g = fixture(), original = g.options.fetchImpl; let release; const wait = new Promise(resolve => release = resolve);
  await assert.rejects(saveStandaloneDraft(g.client, owner, input(), {...g.options, timeoutMs: 10, fetchImpl: async (...args) => {
    const response = await original(...args); if (args[1].body) await wait; return response;
  }}), {code: 'standalone_unconfirmed'});
  release(); await new Promise(resolve => setImmediate(resolve)); assert.equal((await loadStandaloneDraft(g.client, owner, id, g.options)).id, id); assert.equal(creates(g), 1);
});

test('typed projection rejects mismatched identities, invalid states and nested authority while stripping private metadata', () => {
  const f = fixture(), context = {userId: owner, agreementId: id, formCode: 'TXR-1506'};
  assert.equal(projectStandaloneDraft({...f.row, privateJournal: 'PRIVATE'}, context).privateJournal, undefined);
  for (const patch of [{id: sourceId}, {userId: sourceId}, {version: 'bad'}, {status: 'signed'}, {creationFingerprint: undefined},
    {answers: {...f.row.answers, clientNames: ['Wrong QA']}}, {answers: {...f.row.answers, noticeAcknowledgment: false}},
    {sourceRevision: ''}, {deliveryReserved: undefined}]) assert.throws(() => projectStandaloneDraft({...f.row, ...patch}, context), {code: 'standalone_unconfirmed'});
  assert.equal(projectStandaloneDraft({...f.row, creationFingerprint: null, deliveryReserved: true}, context).deliveryReserved, true);
});

test('absent owned read is explicit, rollback cannot look absent, and server errors never print private details', async () => {
  const f = fixture(); assert.equal(await loadStandaloneDraft(f.client, owner, id, f.options), null);
  f.flags.status = 400; await assert.rejects(loadStandaloneDraft(f.client, owner, id, f.options), {code: 'standalone_server_version'});
  f.flags.status = 503; await assert.rejects(loadStandaloneDraft(f.client, owner, id, f.options), error => error.code === 'standalone_unconfirmed' && !error.message.includes('PRIVATE'));
});

test('account changes prevent requests and cannot return private data after an in-flight response', async () => {
  const f = fixture(); f.setOwner(sourceId);
  await assert.rejects(saveStandaloneDraft(f.client, owner, input(), f.options), {code: 'account_changed'}); assert.equal(f.requests.length, 0);
  const g = fixture(); g.flags.saved = true; const original = g.options.fetchImpl;
  await assert.rejects(loadStandaloneDraft(g.client, owner, id, {...g.options, fetchImpl: async (...args) => {
    const result = await original(...args); g.flags.current = false; return result;
  }}), {code: 'account_changed'});
});
