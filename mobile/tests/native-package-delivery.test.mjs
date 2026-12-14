import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {sendNativeDocumentPackage, loadNativePackageDelivery, checkNativePackageDelivery, projectNativePackageReview}
  from '../src/api/custom-document-packages.mjs';

const bridge = `import asyncio,json,unittest
from tests.test_native_package_delivery import NativeDeliveryFixture
async def run(f):
 review=await f.review();body=f.confirmation(review)
 empty=await f.handle(f.lookup());sent=await f.handle(body)
 saved=await f.handle(f.lookup());checked=await f.handle(f.check(review['packageFingerprint']))
 f.row.update(status='draft',sent_at=None,signwell_document_id=None)
 f.row['signwell_delivery_journal'].update(phase='creating',document_id='')
 unknown=await f.handle(f.lookup());unknown_check=await f.handle(f.check(review['packageFingerprint']))
 return {'review':review,'body':body,'empty':empty,'sent':sent,'saved':saved,'checked':checked,'unknown':unknown,'unknownCheck':unknown_check}
with NativeDeliveryFixture(unittest.TestCase()) as fixture: result=asyncio.run(run(fixture))
print(json.dumps(result))
`;
const actual = JSON.parse(execFileSync(process.env.HOF_PYTHON || 'python3', ['-c', bridge], {
  cwd: fileURLToPath(new URL('../../', import.meta.url)), encoding: 'utf8', env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}, timeout: 5000}));
const owner = actual.sent.package.ownerUserId, packageId = actual.sent.packageId;
const context = Object.fromEntries(['packageId', 'expectedVersion', 'agreementIds', 'disclosureIds'].map(key => [key, actual.review[key]]));
const review = () => projectNativePackageReview(actual.review, owner, context);
const confirmation = () => ({confirmed: true, viewedDocuments: [0]});
function fixture() {
  let currentOwner = owner; const requests = [];
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: currentOwner}}}})}};
  const options = {fetchImpl: async (url, init) => {
    const body = JSON.parse(init.body); requests.push(body);
    const value = body.action === 'send_native_document_package' ? actual.sent
      : body.action === 'get_native_document_package_delivery' ? actual.saved : actual.checked;
    return Response.json({ok: true, ...structuredClone(value)});
  }};
  return {client, options, requests, setOwner: value => {currentOwner = value;}};
}

test('actual Python confirmation DTO and persisted receipt round trip through one native Send', async () => {
  const f = fixture(), result = await sendNativeDocumentPackage(f.client, owner, review(), confirmation(), f.options);
  assert.deepEqual(f.requests, [actual.body]); assert.equal(result.state, 'sent'); assert.equal(result.statusSource, 'send');
  assert.equal(result.deliveryConfirmed, true); assert.equal(result.documentId, 'doc-1');
  assert.ok(result.package.version > context.expectedVersion); assert.equal(result.providerRequestCreated, true);
  assert.doesNotMatch(JSON.stringify(result), /signwell_delivery_journal|file_base64|X-Api-Key|signing_url/);
});

test('package UUID alone recovers an owned saved attempt; Check never performs Send', async () => {
  const f = fixture(), saved = await loadNativePackageDelivery(f.client, owner, packageId, f.options);
  assert.equal(saved.statusSource, 'saved'); assert.equal(saved.providerRequestCreated, false);
  assert.equal(saved.packageFingerprint, actual.review.packageFingerprint);
  const checked = await checkNativePackageDelivery(f.client, owner, {packageId, packageFingerprint: saved.packageFingerprint}, f.options);
  assert.equal(checked.statusSource, 'provider'); assert.equal(checked.deliveryConfirmed, true);
  assert.deepEqual(f.requests.map(row => row.action), ['get_native_document_package_delivery', 'check_native_document_package_delivery']);
  assert.deepEqual(Object.keys(f.requests[0]).sort(), ['action', 'nativePackageDeliveryVersion', 'packageId']);
});

test('no saved attempt is not a delivery confirmation and supplies no invitation permission', async () => {
  const f = fixture(), result = await loadNativePackageDelivery(f.client, owner, packageId, {...f.options,
    fetchImpl: async () => Response.json({ok: true, ...actual.empty})});
  assert.equal(result.state, 'no_saved_attempt'); assert.equal(result.deliveryConfirmed, false); assert.equal(result.documentId, null);
});

test('unknown creation remains a saved attempt through lookup and Check without a fabricated provider ID', async () => {
  const f = fixture(), saved = await loadNativePackageDelivery(f.client, owner, packageId, {...f.options,
    fetchImpl: async () => Response.json({ok: true, ...actual.unknown})});
  assert.equal(saved.state, 'creation_unconfirmed'); assert.equal(saved.documentId, null); assert.equal(saved.deliveryConfirmed, false);
  const checked = await checkNativePackageDelivery(f.client, owner, {packageId, packageFingerprint: saved.packageFingerprint}, {...f.options,
    fetchImpl: async () => Response.json({ok: true, ...actual.unknownCheck})});
  assert.equal(checked.state, 'creation_unconfirmed'); assert.equal(checked.providerRequestCreated, false); assert.equal(checked.statusSource, 'saved');
});

test('all-file viewing, explicit confirmation, server availability and exact selection are required before transport', async () => {
  const f = fixture();
  for (const input of [{confirmed: false, viewedDocuments: [0]}, {confirmed: true, viewedDocuments: []},
    {confirmed: true, viewedDocuments: [0, 0]}, {confirmed: true, viewedDocuments: [true]}, {...confirmation(), recipients: []}]) {
    await assert.rejects(sendNativeDocumentPackage(f.client, owner, review(), input, f.options));
  }
  await assert.rejects(sendNativeDocumentPackage(f.client, owner, {...review(), combinedSigningAvailable: false}, confirmation(), f.options));
  await assert.rejects(sendNativeDocumentPackage(f.client, owner, {...review(), agreementIds: []}, confirmation(), f.options));
  assert.equal(f.requests.length, 0);
});

test('incomplete, cross-owner, stale and contradictory successful receipts cannot confirm delivery', async () => {
  const changes = [r => {r.deliveryConfirmed = false;}, r => {r.package.ownerUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';},
    r => {r.packageFingerprint = 'b'.repeat(64);}, r => {r.package.version = context.expectedVersion;},
    r => {r.package.clientInfo.parties[0].email = 'changed@example.test';}, r => {r.statusSource = 'saved';},
    r => {r.providerRequestCreated = false;}, r => {r.testMode = null;}, r => {delete r.nativePackageDeliveryVersion;},
    r => {r.documentId = 'https://private.example/sign';}, r => {r.package.sent = false;}];
  for (const change of changes) {
    const f = fixture(), raw = structuredClone(actual.sent); change(raw);
    await assert.rejects(sendNativeDocumentPackage(f.client, owner, review(), confirmation(), {...f.options,
      fetchImpl: async () => Response.json({ok: true, ...raw})}));
  }
});

test('unknown send failures and deadlines perform one POST and retain an unconfirmed result', async () => {
  for (const respond of [async () => {throw Error('PRIVATE');}, async () => Response.json({error: 'PRIVATE'}, {status: 503}),
    async () => new Promise(() => {})]) {
    const f = fixture(); let calls = 0;
    await assert.rejects(sendNativeDocumentPackage(f.client, owner, review(), confirmation(), {...f.options, timeoutMs: 5,
      fetchImpl: (...args) => {calls++; return respond(...args);}}), failure => failure.code === 'package_delivery_unconfirmed' && !failure.message.includes('PRIVATE'));
    assert.equal(calls, 1);
  }
});

test('account changes before or after submission cannot expose a stale private delivery receipt', async () => {
  const f = fixture(); f.setOwner('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  await assert.rejects(sendNativeDocumentPackage(f.client, owner, review(), confirmation(), f.options), {code: 'account_changed'});
  assert.equal(f.requests.length, 0); f.setOwner(owner);
  await assert.rejects(sendNativeDocumentPackage(f.client, owner, review(), confirmation(), {...f.options, fetchImpl: async () => {
    f.setOwner('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); return Response.json({ok: true, ...actual.sent});
  }}), {code: 'account_changed'});
});

test('contacts and source/viewed arrays are captured before asynchronous authentication', async () => {
  const f = fixture(), selected = review(), accepted = confirmation(), session = f.client.auth.getSession;
  f.client.auth.getSession = async () => {selected.recipients[0].email = 'changed@example.test'; selected.agreementIds.length = 0; accepted.viewedDocuments.length = 0; return session();};
  await sendNativeDocumentPackage(f.client, owner, selected, accepted, f.options);
  assert.deepEqual(f.requests[0], actual.body);
});

test('status Check refuses changed fingerprints, unexpected provider creation and malformed lookups', async () => {
  const f = fixture(), input = {packageId, packageFingerprint: actual.review.packageFingerprint};
  for (const raw of [{...actual.checked, packageFingerprint: 'b'.repeat(64)}, {...actual.checked, providerRequestCreated: true},
    {...actual.checked, statusSource: 'saved'}]) {
    await assert.rejects(checkNativePackageDelivery(f.client, owner, input, {...f.options, fetchImpl: async () => Response.json({ok: true, ...raw})}));
  }
  await assert.rejects(checkNativePackageDelivery(f.client, owner, {...input, confirmed: true}, f.options));
  await assert.rejects(loadNativePackageDelivery(f.client, owner, 'invalid', f.options));
  assert.equal(f.requests.length, 0);
});
