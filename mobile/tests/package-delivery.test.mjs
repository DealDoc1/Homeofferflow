import test from 'node:test';
import assert from 'node:assert/strict';
import {createPackageDelivery} from '../src/packages/package-delivery.mjs';
import {packageDeliveryFixture, deliveryStates, deliveryOwner, deliveryInput} from './helpers/package-delivery-fixture.mjs';
const sends = f => f.requests.filter(row => row.action === 'send_native_document_package');

test('confirmed PDF receipt loads unchecked and one deliberate Send returns the actual persisted delivery', async () => {
  const f = packageDeliveryFixture(); assert.equal(await f.model.send(), false); await f.model.load();
  assert.equal(f.model.getSnapshot().phase, 'confirm'); assert.equal(f.model.getSnapshot().confirmed, false);
  assert.equal(await f.model.send(), false); assert.equal(sends(f).length, 0);
  f.model.setConfirmed(true); assert.equal(await f.model.send(), true);
  assert.equal(f.model.getSnapshot().phase, 'sent'); assert.equal(f.model.getSnapshot().confirmed, false);
  assert.deepEqual(sends(f), [deliveryStates.body]); assert.equal(await f.model.send(), false);
  let result; assert.equal(await f.model.complete(value => {result = value;}), true);
  assert.equal(result.deliveryConfirmed, true); assert.equal(result.documentId, 'doc-1');
  assert.equal(await f.model.complete(() => {throw Error('repeat');}), false); assert.deepEqual(f.storageCalls, []);
});

test('missing or duplicate PDF attestations and another account cannot construct confirmation', () => {
  const f = packageDeliveryFixture();
  for (const viewedDocuments of [[], [0, 0], [true], [1]]) {
    assert.throws(() => createPackageDelivery({userId: deliveryOwner, packageId: deliveryInput.packageId,
      receipt: {...f.receipt, viewedDocuments}, services: f.services, isCurrent: () => true}));
  }
  assert.throws(() => createPackageDelivery({userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', packageId: deliveryInput.packageId,
    receipt: f.receipt, services: f.services, isCurrent: () => true}));
  assert.equal(f.requests.length, 0);
});

test('unknown Send becomes Check only, survives reload and never offers a direct retry', async () => {
  for (const sendFailureAttempt of ['unknown', 'empty']) {
    const f = packageDeliveryFixture(); f.flags.sendFails = true; f.flags.sendFailureAttempt = sendFailureAttempt;
    await f.model.load(); f.model.setConfirmed(true); assert.equal(await f.model.send(), false);
    assert.equal(f.model.getSnapshot().phase, 'uncertain'); assert.equal(f.model.setConfirmed(true), false);
    await f.model.checkStatus(); assert.equal(await f.model.send(), false);
    await f.model.load(); assert.equal(await f.model.send(), false);
    assert.equal(f.model.getSnapshot().submitted, true); assert.equal(sends(f).length, 1);
    assert.doesNotMatch(f.model.getSnapshot().error || '', /PRIVATE/);
  }
});

test('saved draft, unknown creation and terminal states never re-enter initial Send', async () => {
  for (const [attempt, phase] of [['draft', 'draft'], ['unknown', 'creation_unconfirmed'], ['saved', 'sent'], ['signed', 'signed'], ['void', 'void']]) {
    const f = packageDeliveryFixture(); f.flags.attempt = attempt; await f.model.load();
    assert.equal(f.model.getSnapshot().phase, phase); assert.equal(f.model.setConfirmed(true), false);
    assert.equal(await f.model.send(), false); await f.model.checkStatus(); assert.equal(sends(f).length, 0);
    assert.equal(f.requests.filter(row => row.action === 'review_native_document_package').length, 0);
  }
});

test('UUID-only status restoration can check sent state and cannot send without a PDF receipt', async () => {
  const f = packageDeliveryFixture({statusOnly: true}); await f.model.load();
  assert.equal(f.model.getSnapshot().phase, 'needs_review'); assert.equal(f.model.getSnapshot().review, null);
  assert.equal(f.model.setConfirmed(true), false); f.flags.attempt = 'saved'; await f.model.checkStatus();
  assert.equal(f.model.getSnapshot().phase, 'sent'); assert.equal(f.model.getSnapshot().attempt.statusSource, 'provider');
  assert.equal(sends(f).length, 0);
});

test('changed source fingerprint, clients or package version invalidate reviewed consent before Send', async () => {
  const changedSource = packageDeliveryFixture(); changedSource.reviewResponse.packageFingerprint = 'b'.repeat(64);
  assert.equal(await changedSource.model.load(), false); assert.equal(changedSource.model.getSnapshot().phase, 'changed');
  assert.equal(changedSource.model.setConfirmed(true), false); assert.equal(sends(changedSource).length, 0);
  const f = packageDeliveryFixture(), original = f.services.loadAttempt;
  await f.model.load(); f.model.setConfirmed(true);
  f.services.loadAttempt = async (...args) => {const value = await original(...args); value.package.version++; return value;};
  assert.equal(await f.model.send(), false); assert.equal(f.model.getSnapshot().phase, 'changed'); assert.equal(sends(f).length, 0);
});

test('a claim appearing after review is checked rather than causing a second provider attempt', async () => {
  const f = packageDeliveryFixture(); await f.model.load(); f.model.setConfirmed(true); f.flags.attempt = 'unknown';
  assert.equal(await f.model.send(), false); assert.equal(f.model.getSnapshot().phase, 'creation_unconfirmed');
  assert.equal(sends(f).length, 0);
});

test('server signing availability can turn off without invalidating the already viewed PDFs', async () => {
  const f = packageDeliveryFixture(); f.reviewResponse.combinedSigningAvailable = false;
  assert.equal(await f.model.load(), true); assert.equal(f.model.getSnapshot().phase, 'unavailable');
  assert.equal(f.model.setConfirmed(true), false); assert.equal(await f.model.send(), false);
});

test('double Send and checkbox changes are blocked while the first request is pending', async () => {
  const f = packageDeliveryFixture(); let release;
  await f.model.load(); f.model.setConfirmed(true);
  f.flags.onRequest = body => body.action === 'send_native_document_package' ? new Promise(resolve => {release = resolve;}) : undefined;
  const first = f.model.send(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.model.getSnapshot().phase, 'sending'); assert.equal(await f.model.send(), false);
  assert.equal(f.model.setConfirmed(true), false); release(); assert.equal(await first, true); assert.equal(sends(f).length, 1);
});

test('late responses after account change or disposal cannot display private receipts or complete navigation', async () => {
  const f = packageDeliveryFixture(); let release;
  await f.model.load(); f.model.setConfirmed(true);
  f.flags.onRequest = body => body.action === 'send_native_document_package' ? new Promise(resolve => {release = resolve;}) : undefined;
  const pending = f.model.send(); await new Promise(resolve => setImmediate(resolve));
  f.flags.current = false; f.model.dispose(); release(); assert.equal(await pending, false);
  assert.equal(f.model.getSnapshot().review, null); assert.equal(f.model.getSnapshot().attempt, null);
  assert.equal(await f.model.complete(() => {throw Error('stale callback');}), false);
});

test('Check binds the saved document ID and errors retain the original attempt without creating another', async () => {
  const f = packageDeliveryFixture(); f.flags.attempt = 'draft'; await f.model.load();
  f.services.checkAttempt = async () => ({...deliveryStates.draftCheck, documentId: 'different-document'});
  assert.equal(await f.model.checkStatus(), false); assert.equal(f.model.getSnapshot().phase, 'uncertain');
  assert.equal(await f.model.send(), false); assert.equal(sends(f).length, 0);
});
