import test from 'node:test';
import assert from 'node:assert/strict';
import {loadNativePackageReview, loadNativePackagePdf} from '../src/api/custom-document-packages.mjs';
import {nativePackageReviewFixture, reviewOwner, reviewInput, actualPackageReview} from './helpers/native-package-review-fixture.mjs';
import {createNativePackagePdfPreview} from '../src/packages/native-package-pdf-preview.mjs';
import {createNativePackageRuntime} from '../src/packages/native-package-runtime.mjs';

test('actual backend PDF and identity headers round trip through the SDK without rewriting or sending', async () => {
  const f = nativePackageReviewFixture(), review = await loadNativePackageReview(f.client, reviewOwner, reviewInput, f.apiOptions);
  const result = await loadNativePackagePdf(f.client, reviewOwner, review, 0, f.apiOptions);
  assert.deepEqual(Buffer.from(result), Buffer.from(actualPackageReview.pdf, 'base64'));
  assert.deepEqual(f.requests[1], {action: 'preview_native_document_package', nativePackageReviewVersion: 1,
    ...reviewInput, confirmedPackageFingerprint: review.packageFingerprint, documentIndex: 0,
    expectedSourceVersion: review.documents[0].sourceVersion});
});

test('every mismatched binding header and wrong type or length rejects before confirming any preview', async () => {
  const f = nativePackageReviewFixture(), review = await loadNativePackageReview(f.client, reviewOwner, reviewInput, f.apiOptions);
  for (const name of Object.keys(actualPackageReview.headers)) {
    const headers = {...actualPackageReview.headers, [name]: 'wrong'};
    await assert.rejects(loadNativePackagePdf(f.client, reviewOwner, review, 0, {...f.apiOptions,
      fetchImpl: async () => new Response(Buffer.from(actualPackageReview.pdf, 'base64'), {headers})}));
  }
  await assert.rejects(loadNativePackagePdf(f.client, reviewOwner, review, 1, f.apiOptions));
  assert.equal(f.requests.length, 1);
});

test('late binary response after deadline erases bytes and cannot reach a viewer', async () => {
  const f = nativePackageReviewFixture(), review = await loadNativePackageReview(f.client, reviewOwner, reviewInput, f.apiOptions);
  let release; const content = Uint8Array.from(Buffer.from(actualPackageReview.pdf, 'base64'));
  const pending = loadNativePackagePdf(f.client, reviewOwner, review, 0, {...f.apiOptions, timeoutMs: 5,
    fetchImpl: async () => ({status: 200, headers: new Headers(actualPackageReview.headers),
      arrayBuffer: () => new Promise(resolve => {release = () => resolve(content.buffer);})})});
  await assert.rejects(pending); release(); await new Promise(resolve => setImmediate(resolve));
  assert.ok(content.every(value => value === 0)); assert.deepEqual(f.actions, []);
});

test('account change after PDF bytes arrive erases downloaded data', async () => {
  const f = nativePackageReviewFixture(), review = await loadNativePackageReview(f.client, reviewOwner, reviewInput, f.apiOptions);
  const content = Uint8Array.from(Buffer.from(actualPackageReview.pdf, 'base64'));
  await assert.rejects(loadNativePackagePdf(f.client, reviewOwner, review, 0, {...f.apiOptions,
    fetchImpl: async () => ({status: 200, headers: new Headers(actualPackageReview.headers), arrayBuffer: async () => {
      f.setOwner('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'); return content.buffer;
    }})}), {code: 'account_changed'});
  assert.ok(content.every(value => value === 0));
});

test('SDK accepts a streamed PDF larger than the old five-MiB mobile output limit', async () => {
  const f = nativePackageReviewFixture(), review = await loadNativePackageReview(f.client, reviewOwner, reviewInput, f.apiOptions);
  const content = new Uint8Array(6 * 1024 * 1024); content.set([37, 80, 68, 70, 45]);
  const bytes = await loadNativePackagePdf(f.client, reviewOwner, review, 0, {...f.apiOptions,
    fetchImpl: async () => new Response(content, {headers: {...actualPackageReview.headers, 'Content-Length': String(content.length)}})});
  assert.deepEqual(bytes, content); bytes.fill(0);
});

test('PDF request captures the reviewed source selection before asynchronous authentication', async () => {
  const f = nativePackageReviewFixture(), review = await loadNativePackageReview(f.client, reviewOwner, reviewInput, f.apiOptions);
  const session = f.client.auth.getSession;
  f.client.auth.getSession = async () => {review.agreementIds[0] = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'; return session();};
  const bytes = await loadNativePackagePdf(f.client, reviewOwner, review, 0, f.apiOptions);
  assert.deepEqual(f.requests.at(-1).agreementIds, reviewInput.agreementIds); bytes.fill(0);
});

function viewerFixture() {
  let exists = false, saved, release; const calls = [], flags = {};
  class File {
    get exists() {return exists;}
    async create() {exists = true;}
    async write(bytes) {saved = new Uint8Array(bytes); if (flags.delay) await new Promise(resolve => {release = resolve;});}
    async delete() {exists = false; saved?.fill(0); calls.push('delete');}
  }
  const output = {available: async () => true, open: async (file, options) => {calls.push(options.action); return options.action === 'preview' ? {opened: true} : {dialogOpened: true};}};
  return {preview: createNativePackagePdfPreview({File, Paths: {cache: 'private'}, output}), calls, flags,
    exists: () => exists, saved: () => saved, release: () => release?.()};
}

test('large private PDF uses native preview/print/share and clears its private copy explicitly', async () => {
  const f = viewerFixture(), bytes = new Uint8Array(6 * 1024 * 1024); bytes.set([37, 80, 68, 70, 45]);
  for (const action of ['preview', 'print', 'share']) {
    const result = await f.preview.open({bytes, action}); assert.equal(result[action === 'preview' ? 'opened' : 'dialogOpened'], true);
    assert.deepEqual(f.saved(), bytes); assert.equal(f.exists(), true);
    await f.preview.clear(); assert.equal(f.exists(), false);
  }
  assert.deepEqual(f.calls.filter(value => value !== 'delete'), ['preview', 'print', 'share']); assert.equal(bytes[0], 37);
});

test('clearing during a delayed file write invalidates the old viewer before allowing another open', async () => {
  const f = viewerFixture(); f.flags.delay = true; const bytes = Uint8Array.from([37, 80, 68, 70, 45]);
  const pending = f.preview.open({bytes}); const rejected = assert.rejects(pending);
  await new Promise(resolve => setImmediate(resolve)); const cleared = f.preview.clear();
  await assert.rejects(f.preview.open({bytes})); f.release(); await rejected; await cleared;
  assert.equal(f.exists(), false); assert.deepEqual(f.calls.filter(value => value !== 'delete'), []);
});

test('concrete package runtime exposes the actual SDK review and disposes its native PDF scope', async () => {
  const f = nativePackageReviewFixture(), secureStore = {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
    getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {}};
  const runtime = createNativePackageRuntime({client: f.client, secureStore, uuid: {v4() {}}, pdfPreview: f.pdfPreview, apiOptions: f.apiOptions});
  const session = runtime.createSession({userId: reviewOwner, isCurrent: () => true}), model = session.createDocumentReview(reviewInput);
  assert.equal(await model.load(), true); assert.equal(await model.open(0), true); assert.equal(model.getSnapshot().canContinue, true);
  assert.equal(f.requests.filter(row => row.action === 'review_native_document_package').length, 1);
  f.raw.packageFingerprint = 'b'.repeat(64);
  assert.equal(await model.continue(() => {}), false); assert.equal(model.getSnapshot().phase, 'changed');
  session.dispose(); assert.equal(model.isCurrent(), false); assert.equal(await model.open(0), false);
  assert.ok(f.clears() >= 2); assert.ok(f.requests.every(row => !/send|create|update/.test(row.action)));
});
