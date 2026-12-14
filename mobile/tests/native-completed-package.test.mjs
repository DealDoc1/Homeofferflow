import test from 'node:test';
import assert from 'node:assert/strict';
import {loadNativeCompletedPackagePdf} from '../src/api/custom-document-packages.mjs';
import {completedPackageFixture, completedPackageData} from './helpers/completed-package-fixture.mjs';
import {deliveryOwner} from './helpers/package-delivery-fixture.mjs';
const downloads = f => f.requests.filter(row => row.action === 'download_native_document_package_pdf');

test('actual completed service DTO downloads original bytes with exact owned version/updated-at/ID/fingerprint request', async () => {
  const f = completedPackageFixture(), fetch = f.apiOptions.fetchImpl;
  f.apiOptions.fetchImpl = (url, init) => {assert.equal(init.headers.Accept, 'application/pdf'); return fetch(url, init);};
  const bytes = await loadNativeCompletedPackagePdf(f.client, deliveryOwner, f.data.attempt, f.apiOptions);
  assert.deepEqual(bytes, new Uint8Array(Buffer.from(f.data.pdf, 'base64'))); assert.deepEqual(downloads(f), [completedPackageData.request]); bytes.fill(0);
});

test('only signed current package receipts can request completed documents', async () => {
  const f = completedPackageFixture();
  for (const attempt of [f.scenarios.saved, f.scenarios.draft, f.scenarios.unknown, f.scenarios.void]) await assert.rejects(loadNativeCompletedPackagePdf(f.client, deliveryOwner, attempt, f.apiOptions));
  await assert.rejects(loadNativeCompletedPackagePdf(f.client, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', f.data.attempt, f.apiOptions));
  assert.equal(downloads(f).length, 0);
});

test('completed PDF protocol, ID, source fingerprint, version, timestamp, kind, length and MIME headers are mandatory', async () => {
  for (const key of Object.keys(completedPackageData.headers)) {
    const f = completedPackageFixture(); f.data.headers[key] = 'wrong';
    await assert.rejects(loadNativeCompletedPackagePdf(f.client, deliveryOwner, f.data.attempt, f.apiOptions));
    assert.equal(f.viewed.length, 0);
  }
  const f = completedPackageFixture(); f.data.pdf = Buffer.from('%PDF-invalid-truncated').toString('base64');
  await assert.rejects(loadNativeCompletedPackagePdf(f.client, deliveryOwner, f.data.attempt, f.apiOptions)); assert.ok(f.buffers.every(row => row.every(value => value === 0)));
});

test('late binary responses after the account epoch changes are erased and never returned', async () => {
  const f = completedPackageFixture(); const original = f.apiOptions.fetchImpl;
  f.apiOptions.fetchImpl = async (...args) => {const response = await original(...args); const read = response.arrayBuffer;
    // Explicitly exercise React Native's no-stream fallback; streaming account changes have separate coverage.
    return {status:response.status,headers:response.headers,arrayBuffer:async()=>{const value=await read();f.flags.current=false;return value;}};};
  await assert.rejects(loadNativeCompletedPackagePdf(f.client, deliveryOwner, f.data.attempt, {...f.apiOptions, isCurrent: () => f.flags.current}));
  assert.ok(f.buffers.length>0);assert.ok(f.buffers.every(row => row.every(value => value === 0))); assert.equal(f.viewed.length, 0);
});
