import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadNativePackageDelivery, loadNativePackageRecoveryReview, projectNativePackageReview,
  projectNativePackageRecoveryReview, loadNativePackageRecoveryPdf, recoverNativeDocumentPackage, sendNativeDocumentPackage}
  from '../src/api/custom-document-packages.mjs';

const bridge = `import asyncio,base64,json,unittest
from tests.test_native_package_recovery import NativeRecoveryFixture
async def run(f):
 request=await f.start();saved=await f.handle(f.lookup());meta=await f.describe(request)
 preview=f.preview_request(request,meta);content,name,headers=await f.preview(preview)
 body=f.send_request(request,meta);f.fx.failure=None;result=await f.recover(body)
 return {'request':request,'saved':saved,'review':meta,'preview':preview,'pdf':base64.b64encode(content).decode(),'headers':{'Content-Type':'application/pdf','Content-Length':str(len(content)),**headers},'body':body,'result':result}
with NativeRecoveryFixture(unittest.TestCase()) as fixture: result=asyncio.run(run(fixture))
print(json.dumps(result))
`;
const actual = JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', bridge], {
  cwd: fileURLToPath(new URL('../../', import.meta.url)), encoding: 'utf8', env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));
const owner = actual.saved.package.ownerUserId, packageId = actual.saved.packageId;
const input = Object.fromEntries(['packageId', 'expectedVersion', 'agreementIds', 'disclosureIds', 'expectedDocumentId', 'expectedRequestFingerprint'].map(key => [key, actual.request[key]]));
const confirmation = () => ({confirmed: true, viewedDocuments: [0]});
function fixture() {
  let currentOwner = owner; const requests = [];
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: currentOwner}}}})}};
  const options = {fetchImpl: async (url, init) => {
    const body = JSON.parse(init.body); requests.push(body);
    if (body.action === 'preview_native_document_package_recovery') return new Response(Buffer.from(actual.pdf, 'base64'), {headers: actual.headers});
    const value = body.action === 'get_native_document_package_delivery' ? actual.saved
      : body.action === 'review_native_document_package_recovery' ? actual.review : actual.result;
    return Response.json({ok: true, ...structuredClone(value)});
  }};
  return {client, options, requests, setOwner: value => {currentOwner = value;}};
}
const review = () => projectNativePackageRecoveryReview(actual.review, owner, input);

test('actual Python source selection, recovery review, PDF and same-ID receipt interoperate through native SDK', async () => {
  const f = fixture(), saved = await loadNativePackageDelivery(f.client, owner, packageId, f.options);
  assert.deepEqual(saved.recoverySelection, {agreementIds: input.agreementIds, disclosureIds: []});
  const meta = await loadNativePackageRecoveryReview(f.client, owner, input, f.options);
  const bytes = await loadNativePackageRecoveryPdf(f.client, owner, meta, 0, f.options);
  assert.deepEqual(Buffer.from(bytes), Buffer.from(actual.pdf, 'base64')); bytes.fill(0);
  const result = await recoverNativeDocumentPackage(f.client, owner, meta, confirmation(), f.options);
  assert.equal(result.documentId, input.expectedDocumentId); assert.equal(result.recovered, true); assert.equal(result.providerRequestCreated, false);
  assert.equal(result.deliveryConfirmed, true); assert.deepEqual(f.requests.at(-1), actual.body);
  assert.deepEqual(f.requests[2], actual.preview);
});

test('tracked recovery metadata cannot enter initial Send or an untracked PDF review', async () => {
  const f = fixture(), meta = review(), selected = Object.fromEntries(['packageId', 'expectedVersion', 'agreementIds', 'disclosureIds'].map(key => [key, input[key]]));
  assert.throws(() => projectNativePackageReview(meta, owner, selected));
  await assert.rejects(sendNativeDocumentPackage(f.client, owner, meta, confirmation(), f.options)); assert.equal(f.requests.length, 0);
});

test('wrong saved identity, versions, fingerprints and missing recovery markers reject metadata', () => {
  for (const changed of [{nativePackageRecoveryVersion: 0}, {nativePackageReviewVersion: undefined}, {documentId: 'different-document'},
    {requestFingerprint: 'b'.repeat(64)}, {recoveryFingerprint: 'bad'}, {package: {...actual.review.package, deliveryTracked: false}},
    {package: {...actual.review.package, deliveryReserved: false}}, {package: {...actual.review.package, version: input.expectedVersion + 1}}]) {
    assert.throws(() => projectNativePackageRecoveryReview({...actual.review, ...changed}, owner, input));
  }
});

test('malformed source-order hints fail and legacy absent hints remain readable', async () => {
  const f = fixture();
  for (const selection of [{agreementIds: [], disclosureIds: []}, {agreementIds: [...input.agreementIds, ...input.agreementIds], disclosureIds: []},
    {agreementIds: input.agreementIds, disclosureIds: [], extra: 'reject'}]) {
    await assert.rejects(loadNativePackageDelivery(f.client, owner, packageId, {...f.options,
      fetchImpl: async () => Response.json({ok: true, ...actual.saved, recoverySelection: selection})}));
  }
  const raw = structuredClone(actual.saved); delete raw.recoverySelection;
  assert.equal((await loadNativePackageDelivery(f.client, owner, packageId, {...f.options, fetchImpl: async () => Response.json({ok: true, ...raw})})).recoverySelection, null);
});

test('every saved PDF and new explicit confirmation are required before recovery transport', async () => {
  const f = fixture();
  for (const accepted of [{confirmed: false, viewedDocuments: [0]}, {confirmed: true, viewedDocuments: []},
    {confirmed: true, viewedDocuments: [0, 0]}, {confirmed: true, viewedDocuments: [true]}, {...confirmation(), clientEmails: []}]) {
    await assert.rejects(recoverNativeDocumentPackage(f.client, owner, review(), accepted, f.options));
  }
  assert.equal(f.requests.length, 0);
});

test('recovery PDF rejects another provider document or stale review header', async () => {
  const f = fixture();
  for (const key of ['X-HomeOfferFlow-Document-Id', 'X-HomeOfferFlow-Recovery-Fingerprint', 'X-HomeOfferFlow-Source-Version']) {
    await assert.rejects(loadNativePackageRecoveryPdf(f.client, owner, review(), 0, {...f.options,
      fetchImpl: async () => new Response(Buffer.from(actual.pdf, 'base64'), {headers: {...actual.headers, [key]: 'wrong'}})}));
  }
});

test('recovery cannot confirm a replacement document or new creation receipt', async () => {
  const f = fixture();
  for (const change of [{documentId: 'different-document'}, {recovered: false}, {providerRequestCreated: true},
    {packageFingerprint: 'b'.repeat(64)}, {package: {...actual.result.package, version: input.expectedVersion}}]) {
    await assert.rejects(recoverNativeDocumentPackage(f.client, owner, review(), confirmation(), {...f.options,
      fetchImpl: async () => Response.json({ok: true, ...actual.result, ...change})}));
  }
});

test('unknown recovery response is one POST with no automatic retry; account changes hide receipts', async () => {
  const f = fixture(); let calls = 0;
  await assert.rejects(recoverNativeDocumentPackage(f.client, owner, review(), confirmation(), {...f.options,
    fetchImpl: async () => {calls++; return Response.json({error: 'PRIVATE'}, {status: 503});}}), {code: 'package_delivery_unconfirmed'});
  assert.equal(calls, 1);
  await assert.rejects(recoverNativeDocumentPackage(f.client, owner, review(), confirmation(), {...f.options,
    fetchImpl: async () => {f.setOwner('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); return Response.json({ok: true, ...actual.result});}}), {code: 'account_changed'});
});

test('recovery captures existing source/contact/confirmation choices before asynchronous authentication', async () => {
  const f = fixture(), selected = review(), accepted = confirmation(), session = f.client.auth.getSession;
  f.client.auth.getSession = async () => {selected.agreementIds.length = 0; selected.recipients[0].email = 'changed@example.test'; accepted.viewedDocuments.length = 0; return session();};
  await recoverNativeDocumentPackage(f.client, owner, selected, accepted, f.options); assert.deepEqual(f.requests[0], actual.body);
});
