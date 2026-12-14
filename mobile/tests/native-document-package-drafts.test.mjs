import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildNativePackageCreate, createNativeDocumentPackageDraft, loadNativePackageCapabilities,
  loadNativeDocumentPackageAttempt, loadNativeDocumentPackageDraft, projectNativePackageDraft} from '../src/api/custom-document-packages.mjs';

const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', reference = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', packageId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const capabilities = {nativePackageDraftVersion: 1, createRequestRecovery: true, clientDetailsVersion: 1};
const input = () => ({requestId: reference, transaction: 'buyer', documents: ['TXR-1507'],
  clientInfo: {parties: [{name: ' José 李 Buyer ', email: ' QA@EXAMPLE.TEST '}], propertyAddress: ' 123 Example QA Lane '}});
const row = () => ({id: packageId, ownerUserId: owner, requestId: reference, transaction: 'buyer', documents: ['TXR-1507'],
  clientInfo: {parties: [{name: 'José 李 Buyer', email: 'qa@example.test', role: 'buyer'}], propertyAddress: '123 Example QA Lane'},
  version: 1, status: 'draft', saved: true, sent: false, deliveryTracked: false, deliveryReserved: false,
  createdAt: '2026-12-09T20:00:00Z', updatedAt: '2026-12-09T20:00:00Z'});
function fixture() {
  const requests = [], flags = {version: 1, saved: false, lost: false, status: 200}; let current = owner;
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: current}}}})}};
  const options = {fetchImpl: async (url, init) => {
    const body = JSON.parse(init.body); requests.push(body); assert.equal(url, 'https://www.homeofferflow.com/api/admin-dashboard');
    assert.equal(init.redirect, 'error'); assert.equal(init.credentials, 'omit');
    if (body.action === 'native_document_package_capabilities') return Response.json({ok: true, ...capabilities, nativePackageDraftVersion: flags.version});
    if (body.action === 'create_native_document_package_draft') {if (flags.status === 200) flags.saved = true; if (flags.lost) throw Error('PRIVATE');}
    return Response.json({ok: true, ...capabilities, ...(body.packageId ? {packageId: body.packageId} : {requestId: body.requestId}), package: flags.saved ? row() : null}, {status: flags.status});
  }};
  return {client, options, requests, flags, setOwner: value => current = value};
}

test('native create DTO is distinct from legacy save and rejects caller authority and profile/source overrides', () => {
  const body = buildNativePackageCreate(input());
  assert.equal(body.action, 'create_native_document_package_draft'); assert.equal(body.nativePackageDraftVersion, 1);
  assert.ok(body.nativeClientInfo); assert.equal(body.clientInfo, undefined); assert.equal(body.clientRequestId, undefined);
  for (const patch of [{userId: owner}, {packageId}, {version: 1}, {requestId: 'bad'},
    {clientInfo: {parties: [{name: 'QA', email: 'qa@example.test', role: 'broker'}]}},
    {clientInfo: {...input().clientInfo, profileDocuments: {IABS: {url: 'PRIVATE'}}}}]) {
    assert.throws(() => buildNativePackageCreate({...input(), ...patch}));
  }
});

test('server capability is confirmed before one write, and caller edits cannot alter the captured request', async () => {
  const f = fixture(), source = input(), originalFetch = f.options.fetchImpl;
  const result = await createNativeDocumentPackageDraft(f.client, owner, source, {...f.options, fetchImpl: async (...args) => {
    source.requestId = owner; source.documents.push('IABS'); source.clientInfo.parties[0].name = 'Changed'; return originalFetch(...args);
  }});
  assert.equal(result.id, packageId); assert.equal(f.requests.length, 2);
  assert.equal(f.requests[0].action, 'native_document_package_capabilities');
  assert.equal(f.requests[1].requestId, reference); assert.deepEqual(f.requests[1].documents, ['TXR-1507']);
  assert.equal(f.requests[1].nativeClientInfo.parties[0].name, ' José 李 Buyer ');
});

test('older or mismatched server cannot receive a create request', async () => {
  for (const version of [undefined, 0, 2, true]) {
    const f = fixture(); f.flags.version = version;
    await assert.rejects(createNativeDocumentPackageDraft(f.client, owner, input(), f.options), {code: 'package_server_version'});
    assert.equal(f.requests.length, 1); assert.equal(f.flags.saved, false);
  }
});

test('rollback during receipt recovery is not misreported as invalid client details or a missing saved package', async () => {
  const f = fixture(); f.flags.status = 400;
  await assert.rejects(loadNativeDocumentPackageAttempt(f.client, owner, reference, f.options), {code: 'package_server_version'});
  assert.equal(f.requests.length, 1); assert.equal(f.requests[0].requestId, reference);
});

test('lost create reply recovers the same owned reference without creating or submitting another', async () => {
  const f = fixture(); f.flags.lost = true;
  await assert.rejects(createNativeDocumentPackageDraft(f.client, owner, input(), f.options), {code: 'package_save_unconfirmed'});
  f.flags.lost = false;
  const recovered = await loadNativeDocumentPackageAttempt(f.client, owner, reference, f.options);
  assert.equal(recovered.id, packageId); assert.equal(recovered.requestId, reference);
  assert.equal(f.requests.filter(body => body.action.startsWith('create_')).length, 1);
  assert.equal(f.requests.at(-1).action, 'get_native_document_package_attempt');
});

test('absence is read-only and known rejection/conflict/uncertainty have different safe recovery signals', async () => {
  const f = fixture(); assert.equal(await loadNativeDocumentPackageAttempt(f.client, owner, reference, f.options), null);
  assert.equal(f.requests.length, 1); assert.equal(f.flags.saved, false);
  for (const [status, code] of [[400, 'package_details_invalid'], [409, 'package_reference_conflict'], [503, 'package_save_unconfirmed']]) {
    const g = fixture(); g.flags.status = status;
    await assert.rejects(createNativeDocumentPackageDraft(g.client, owner, input(), g.options), failure => failure.code === code && !failure.message.includes('PRIVATE'));
    assert.equal(g.requests.filter(body => body.action.startsWith('create_')).length, 1);
  }
});

test('read-by-ID can reopen a legacy website package without a create reference', async () => {
  const f = fixture(), saved = {...row(), requestId: null, status: 'signed', sent: true, deliveryTracked: true};
  const result = await loadNativeDocumentPackageDraft(f.client, owner, packageId, {...f.options,
    fetchImpl: async () => Response.json({ok: true, ...capabilities, packageId, package: saved})});
  assert.equal(result.id, packageId); assert.equal(result.requestId, null); assert.equal(result.status, 'signed');
});

test('identity/version/date/typed-state mismatches and private fields never become a valid package receipt', () => {
  const original = row(); original.private = 'PRIVATE'; original.clientInfo.storageUrl = 'PRIVATE';
  const clean = projectNativePackageDraft(original, {userId: owner, requestId: reference}); assert.doesNotMatch(JSON.stringify(clean), /PRIVATE/);
  for (const changed of [{...row(), ownerUserId: reference}, {...row(), requestId: owner}, {...row(), version: true},
    {...row(), status: 'PRIVATE'}, {...row(), updatedAt: 'PRIVATE'}, {...row(), sent: 1}, {...row(), documents: ['IABS']}]) {
    assert.throws(() => projectNativePackageDraft(changed, {userId: owner, requestId: reference}), {code: 'package_save_unconfirmed'});
  }
});

test('account changes after capability lookup prevent a write with a new session', async () => {
  const f = fixture(), fetchImpl = f.options.fetchImpl;
  await assert.rejects(createNativeDocumentPackageDraft(f.client, owner, input(), {...f.options, fetchImpl: async (...args) => {
    const result = await fetchImpl(...args); f.setOwner(reference); return result;
  }}), {code: 'account_changed'});
  assert.equal(f.requests.length, 1); assert.equal(f.flags.saved, false);
});

test('actual Python normalization/typed projection interoperates with native DTOs for all four transactions', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const script = `import json,sys
from lib.native_document_packages import creation,project
b=json.loads(sys.stdin.read()); reference,p=creation(b)
r={'id':'${packageId}','agent_user_id':'${owner}','client_request_id':reference,'transaction_type':p['selection']['transaction'],'document_codes':p['selection']['documents'],'client_info':p['clientInfo'],'version':1,'status':'draft','created_at':'2026-12-09T20:00:00Z','updated_at':'2026-12-09T20:00:00Z','sent_at':None,'signwell_document_id':None}
print(json.dumps(project(r,'${owner}',request_id=reference)))
`;
  for (const transaction of ['buyer', 'seller', 'tenant', 'landlord']) {
    const source = {...input(), transaction, documents: ['TXR-1506']};
    const raw = JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', script], {cwd: root,
      input: JSON.stringify(buildNativePackageCreate(source)), encoding: 'utf8', env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));
    const result = projectNativePackageDraft(raw, {userId: owner, requestId: reference});
    assert.equal(result.clientInfo.parties[0].role, transaction); assert.equal(result.clientInfo.parties[0].name, 'José 李 Buyer');
    assert.equal(result.clientInfo.parties[0].email, 'qa@example.test');
  }
});
