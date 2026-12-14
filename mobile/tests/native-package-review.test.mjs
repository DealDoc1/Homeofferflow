import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadNativePackageReview} from '../src/api/custom-document-packages.mjs';

const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', other = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const input = {packageId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', expectedVersion: 1,
  agreementIds: ['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'], disclosureIds: []};
const body = {action: 'review_native_document_package', nativePackageReviewVersion: 1, ...input};
const bridge = `import asyncio,json,sys
from tests.test_native_package_review import NativePackageReviewTests
fixture=NativePackageReviewTests();fixture.setUp()
print(json.dumps({'ok':True,**asyncio.run(fixture.run_review(json.load(sys.stdin)))}))
`;
function server(data = body) {
  return JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', bridge], {
    cwd: fileURLToPath(new URL('../../', import.meta.url)), encoding: 'utf8', input: JSON.stringify(data),
    env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));
}
const actual = server();
function fixture() {
  let currentOwner = owner; const requests = [];
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: currentOwner}}}})}};
  const options = {fetchImpl: async (url, init) => {
    requests.push({url, ...init}); return Response.json(structuredClone(actual));
  }};
  return {client, options, requests, setOwner: value => {currentOwner = value;}};
}

test('actual Python review response projects exact documents and signers through one read-only request', async () => {
  const f = fixture(), result = await loadNativePackageReview(f.client, owner, input, f.options);
  assert.equal(result.package.id, input.packageId); assert.equal(result.documents[0].pageCount, 2);
  assert.deepEqual(result.documents[0].documentCodes, ['TXR-1507', 'TXR-1506']);
  assert.deepEqual(result.recipients, [{id: 'client', name: 'QA Buyer', email: 'qa@example.test'}]);
  assert.equal(result.sent, false); assert.equal(result.providerRequestCreated, false);
  assert.equal(f.requests.length, 1); assert.deepEqual(JSON.parse(f.requests[0].body), body);
  assert.doesNotMatch(JSON.stringify(result), /file_base64|agreement_data|private/);
});

test('malformed version, mismatched ownership/source/pages/signers and partial packages fail closed', async () => {
  const changes = [r => {delete r.nativePackageReviewVersion;}, r => {r.expectedVersion++;}, r => {r.package.ownerUserId = other;},
    r => {r.package.deliveryReserved = true;}, r => {r.documents[0].sourceId = other;},
    r => {r.documents[0].fileName = '../private.pdf';}, r => {r.documents[0].pageCount = 0;},
    r => {r.documents[0].sourceVersion = 'bad';}, r => {r.documents[0].documentCodes.pop();},
    r => {r.documents[0].documentCodes.push('TXR-1506');}, r => {r.documents[0].informationOnly = ['IABS'];},
    r => {r.recipients.push({...r.recipients[0]});}, r => {r.packageFingerprint = 'bad';},
    r => {r.sent = true;}, r => {r.applySigningOrder = true;}, r => {r.providerRequestCreated = true;}];
  for (const change of changes) {
    const f = fixture(), raw = structuredClone(actual); change(raw);
    await assert.rejects(loadNativePackageReview(f.client, owner, input, {...f.options,
      fetchImpl: async () => Response.json(raw)}));
  }
});

test('invalid local selections and authority overrides never authenticate or request', async () => {
  const f = fixture();
  for (const change of [{agreementIds: []}, {expectedVersion: 0}, {agreementIds: [input.agreementIds[0], input.agreementIds[0]]},
    {userId: other}, {confirmed: true}, {disclosureIds: [other, owner]}]) {
    await assert.rejects(loadNativePackageReview(f.client, owner, {...input, ...change}, f.options));
  }
  assert.equal(f.requests.length, 0);
});

test('account change before or after private response rejects review', async () => {
  const f = fixture(); f.setOwner(other);
  await assert.rejects(loadNativePackageReview(f.client, owner, input, f.options), {code: 'account_changed'});
  assert.equal(f.requests.length, 0); f.setOwner(owner);
  await assert.rejects(loadNativePackageReview(f.client, owner, input, {...f.options,
    fetchImpl: async () => {f.setOwner(other); return Response.json(actual);}}), {code: 'account_changed'});
});

test('response deadlines and transport errors cannot confirm review or repeat automatically', async () => {
  for (const fetchImpl of [async () => {throw Error('PRIVATE');}, async () => Response.json({error: 'PRIVATE'}, {status: 503}),
    async () => new Response('x'.repeat(64001), {headers: {'Content-Type': 'application/json'}}), async () => new Promise(() => {})]) {
    const f = fixture(); let calls = 0;
    await assert.rejects(loadNativePackageReview(f.client, owner, input, {...f.options, timeoutMs: 10,
      fetchImpl: (...args) => {calls++; return fetchImpl(...args);}}), failure => !failure.message.includes('PRIVATE'));
    assert.equal(calls, 1);
  }
});

test('session refresh retries only the exact read-only review for the same owner', async () => {
  const f = fixture(); let calls = 0;
  f.client.auth.refreshSession = async () => ({data: {session: {access_token: 'renewed', user: {id: owner}}}});
  const result = await loadNativePackageReview(f.client, owner, input, {...f.options, fetchImpl: async (url, init) => {
    assert.deepEqual(JSON.parse(init.body), body); return ++calls === 1 ? new Response('', {status: 401}) : Response.json(actual);
  }});
  assert.equal(calls, 2); assert.equal(result.sent, false);
});
