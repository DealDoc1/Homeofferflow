import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadDocumentPackageCatalog, validateDocumentPackageSelection, projectDocumentPackageCatalog} from '../src/api/custom-document-packages.mjs';

const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const other = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const root = fileURLToPath(new URL('../../', import.meta.url));
const python = process.env.HOF_PYTHON || 'python3';
const bridge = `import json,sys
from lib.custom_document_package import public_catalog,validate_selection
body=json.loads(sys.stdin.read())
try:
 if body['action']=='get_agent_document_package_catalog': result={'catalog':public_catalog()}
 else: result={'selection':validate_selection(body['documents'],body['transaction'])}
 print(json.dumps({'status':200,'value':{'ok':True,**result}}))
except ValueError as e: print(json.dumps({'status':400,'value':{'error':str(e)}}))
`;
function server(body) {
  return JSON.parse(execFileSync(python, ['-c', bridge], {cwd: root, input: JSON.stringify(body), encoding: 'utf8', env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));
}
const catalog = server({action: 'get_agent_document_package_catalog'}).value.catalog;
function fixture() {
  let currentOwner = owner;
  const requests = [];
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: currentOwner}}}})}};
  const options = {fetchImpl: async (url, init) => {
    const body = JSON.parse(init.body); requests.push({url, init, body});
    const result = server(body); return Response.json(result.value, {status: result.status});
  }};
  return {client, requests, options, setOwner: value => currentOwner = value};
}

test('native library projects the real shared catalog without turning sources into sendable workflows', async () => {
  const f = fixture(), result = await loadDocumentPackageCatalog(f.client, owner, f.options);
  assert.equal(result.documents.length, catalog.documents.length);
  assert.deepEqual(result.documents.map(row => row.code), catalog.documents.map(row => row.code));
  for (const row of result.documents) {
    const source = catalog.documents.find(value => value.code === row.code);
    assert.equal(row.availability, source.availability); assert.equal(row.packageMode, source.package_mode);
  }
  assert.deepEqual(f.requests[0].body, {action: 'get_agent_document_package_catalog'});
  assert.equal(f.requests[0].url, 'https://www.homeofferflow.com/api/admin-dashboard');
  assert.equal(f.requests[0].init.redirect, 'error'); assert.equal(f.requests[0].init.credentials, 'omit');
  assert.equal(result.profileDocuments.IABS.status, 'unavailable');
});

test('library projection strips private provider/source fields and preserves owned IABS readiness only', () => {
  const raw = structuredClone(catalog); raw.private = 'PRIVATE'; raw.documents[0].storagePath = 'PRIVATE';
  raw.profileDocuments = {IABS: {status: 'needs_setup', url: 'PRIVATE'}};
  const result = projectDocumentPackageCatalog(raw); assert.doesNotMatch(JSON.stringify(result), /PRIVATE/);
  assert.equal(result.profileDocuments.IABS.status, 'needs_setup'); result.documents[0].transactions.push('bad');
  assert.notDeepEqual(result.documents[0].transactions, raw.documents[0].transactions);
});

test('unknown versions and malformed catalog/dependency/readiness shapes cannot become an available library', () => {
  for (const change of [raw => raw.schemaVersion = 2, raw => raw.documents.push(raw.documents[0]),
    raw => raw.documents[0].requires.push('TXR-UNKNOWN'), raw => raw.documents[0].availability = 'approved',
    raw => raw.selectionRules.maxSignableDocuments = 0, raw => raw.selectionRules.combinedSigningAvailable = 1]) {
    const raw = structuredClone(catalog); change(raw);
    assert.throws(() => projectDocumentPackageCatalog(raw), {code: 'package_library_unavailable'});
  }
});

test('each transaction uses the actual server selection rules, including IABS, dependencies and exclusive choices', async () => {
  const cases = [
    ['buyer', ['TXR-1507', 'TXR-1506', 'IABS']], ['tenant', ['TXR-1501', 'IABS']],
    ['seller', ['TREC-55-1', 'TREC-61-0']], ['landlord', ['TXR-1506']],
    ['buyer', ['TXR-1507', 'TXR-1501']], ['buyer', ['TREC-55-1']],
    ['seller', ['TREC-61-0']], ['buyer', ['IABS']], ['landlord', ['TXR-2008']],
  ];
  for (const [transaction, documents] of cases) {
    const expected = server({action: 'validate_agent_document_package_selection', transaction, documents});
    const f = fixture(), input = {transaction, documents};
    if (expected.status === 200) assert.deepEqual(await validateDocumentPackageSelection(f.client, owner, input, f.options), expected.value.selection);
    else await assert.rejects(validateDocumentPackageSelection(f.client, owner, input, f.options), {code: 'package_selection_invalid'});
    assert.equal(f.requests.length, 1);
    assert.deepEqual(f.requests[0].body, {action: 'validate_agent_document_package_selection', ...input});
    assert.doesNotMatch(f.requests[0].body.action, /save|create|send|prepare|signature/);
  }
});

test('invalid inputs and attempted authority/client-data overrides stop before authentication or transport', async () => {
  const f = fixture();
  for (const input of [{transaction: 'buyer', documents: []}, {transaction: 'invalid', documents: ['IABS']},
    {transaction: 'buyer', documents: ['IABS', 'IABS']}, {transaction: 'buyer', documents: ['IABS'], userId: other},
    {transaction: 'buyer', documents: ['IABS'], clientInfo: {email: 'private@example.test'}}]) {
    await assert.rejects(validateDocumentPackageSelection(f.client, owner, input, f.options), {code: 'package_selection_invalid'});
  }
  assert.equal(f.requests.length, 0);
});

test('missing or mismatched selection responses never confirm different transaction documents', async () => {
  const f = fixture(), input = {transaction: 'buyer', documents: ['TXR-1507']};
  for (const selection of [null, {transaction: 'seller', documents: input.documents},
    {transaction: 'buyer', documents: ['TXR-1501'], preparationMode: 'existing_workflows', combinedSigningAvailable: false},
    {transaction: 'buyer', documents: input.documents, preparationMode: 'send_immediately', combinedSigningAvailable: true}]) {
    await assert.rejects(validateDocumentPackageSelection(f.client, owner, input, {...f.options,
      fetchImpl: async () => Response.json({ok: true, selection})}), {code: 'package_library_unavailable'});
  }
});

test('sign-out/account changes before requests or while responses load reject stale private data', async () => {
  const f = fixture(); f.setOwner(other);
  await assert.rejects(loadDocumentPackageCatalog(f.client, owner, f.options), {code: 'account_changed'});
  assert.equal(f.requests.length, 0); f.setOwner(owner);
  await assert.rejects(loadDocumentPackageCatalog(f.client, owner, {...f.options,
    fetchImpl: async () => {f.setOwner(other); return Response.json({ok: true, catalog});}}), {code: 'account_changed'});
  await assert.rejects(loadDocumentPackageCatalog(f.client, owner, {...f.options, isCurrent: () => false}), {code: 'account_changed'});
});

test('an expired session refreshes only the same owner and repeats only the fixed read-only request', async () => {
  const f = fixture(); let calls = 0, refreshes = 0;
  f.client.auth.refreshSession = async () => {refreshes++; return {data: {session: {access_token: 'refreshed', user: {id: owner}}}};};
  const result = await loadDocumentPackageCatalog(f.client, owner, {...f.options, fetchImpl: async (url, init) => {
    calls++; assert.deepEqual(JSON.parse(init.body), {action: 'get_agent_document_package_catalog'});
    if (calls === 1) return new Response('', {status: 401});
    assert.equal(init.headers.Authorization, 'Bearer refreshed'); return Response.json({ok: true, catalog});
  }});
  assert.equal(result.schemaVersion, 1); assert.equal(calls, 2); assert.equal(refreshes, 1);
  f.client.auth.refreshSession = async () => ({data: {session: {access_token: 'foreign', user: {id: other}}}});
  await assert.rejects(loadDocumentPackageCatalog(f.client, owner, {...f.options, fetchImpl: async () => new Response('', {status: 401})}), {code: 'account_changed'});
});

test('timeouts, provider errors and oversized/non-JSON responses are bounded and sanitized', async () => {
  const f = fixture();
  for (const fetchImpl of [async () => {throw Error('PRIVATE');}, async () => Response.json({error: 'PRIVATE'}, {status: 503}),
    async () => new Response('PRIVATE', {headers: {'Content-Type': 'text/html'}}),
    async () => new Response('x'.repeat(64001), {headers: {'Content-Type': 'application/json'}})]) {
    await assert.rejects(loadDocumentPackageCatalog(f.client, owner, {...f.options, fetchImpl}), failure => failure.code === 'package_library_unavailable' && !failure.message.includes('PRIVATE'));
  }
  let resolve; const blocked = new Promise(value => resolve = value); let sent = 0;
  const delayed = {auth: {getSession: () => blocked}};
  await assert.rejects(loadDocumentPackageCatalog(delayed, owner, {timeoutMs: 5, fetchImpl: () => {sent++;}}), {code: 'package_library_unavailable'});
  resolve({data: {session: {access_token: 'late', user: {id: owner}}}}); await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(sent, 0);
});
