import test from 'node:test';
import assert from 'node:assert/strict';
import {loadNativePackageHistory, projectNativePackageHistory} from '../src/api/custom-document-packages.mjs';
import {packageHistoryFixture, packageHistoryData, historyOwner} from './helpers/package-history-fixture.mjs';
const other = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

test('actual Python history DTO pages through the SDK with exact read-only requests and stripped contacts/provider data', async () => {
  const f = packageHistoryFixture(); let cursor = null, ids = [];
  do {const page = await loadNativePackageHistory(f.client, historyOwner, cursor, f.apiOptions); ids.push(...page.packages.map(row => row.id)); cursor = page.nextCursor;} while (cursor);
  assert.equal(ids.length, 25); assert.equal(new Set(ids).size, 25); assert.equal(f.requests.length, 3);
  assert.deepEqual(f.requests[0], {action: 'list_native_document_packages', nativePackageHistoryVersion: 1, cursor: null});
  assert.equal(f.requests[1].cursor.updatedAt, '2026-12-09T20:00:00.123456Z');
  const projected = projectNativePackageHistory({...packageHistoryData.pages[0], private: 'PRIVATE'}, historyOwner);
  assert.doesNotMatch(JSON.stringify(projected), /PRIVATE|fictional@example/); assert.deepEqual(f.storageCalls, []); f.session.dispose();
});

test('wrong owners, protocol, order, duplicate IDs, boundaries and cursors cannot look like a valid history', () => {
  const base = packageHistoryData.pages[0];
  for (const mutate of [raw => {raw.nativePackageHistoryVersion = true;}, raw => {raw.ownerUserId = other;},
    raw => {raw.packages[0].ownerUserId = other;}, raw => {raw.packages.reverse();}, raw => {raw.packages[1] = raw.packages[0];},
    raw => {raw.hasMore = false;}, raw => {raw.nextCursor.id = other;}, raw => {raw.packages[0].version = true;},
    raw => {raw.packages[0].updatedAt = '2026-12-09';}, raw => {raw.packages.pop();}]) {
    const raw = structuredClone(base); mutate(raw); assert.throws(() => projectNativePackageHistory(raw, historyOwner));
  }
  assert.throws(() => projectNativePackageHistory(base, historyOwner, base.nextCursor));
  assert.throws(() => projectNativePackageHistory(base, historyOwner, {id: other, updatedAt: base.nextCursor.updatedAt, extra: true}));
});

test('invalid cursor is rejected before auth/network; captured valid cursor cannot be changed while auth is pending', async () => {
  const f = packageHistoryFixture(); await assert.rejects(loadNativePackageHistory(f.client, historyOwner, {id: 'bad', updatedAt: 'bad'}, f.apiOptions));
  assert.equal(f.requests.length, 0); let release; const get = f.client.auth.getSession;
  f.client.auth.getSession = async () => {if (!release) await new Promise(resolve => {release = resolve;}); return get();};
  const cursor = structuredClone(packageHistoryData.pages[0].nextCursor), pending = loadNativePackageHistory(f.client, historyOwner, cursor, f.apiOptions);
  cursor.id = other; await new Promise(resolve => setImmediate(resolve)); release(); await pending;
  assert.deepEqual(f.requests[0].cursor, packageHistoryData.pages[0].nextCursor); f.session.dispose();
});

test('failed or stale-account reads retain safe error codes and never pass a private history response', async () => {
  const f = packageHistoryFixture(); f.flags.fail = true;
  await assert.rejects(loadNativePackageHistory(f.client, historyOwner, null, f.apiOptions), error => !error.message.includes('PRIVATE'));
  f.flags.fail = false; f.flags.owner = other; await assert.rejects(loadNativePackageHistory(f.client, historyOwner, null, f.apiOptions), {code: 'account_changed'});
  f.session.dispose();
});

test('cursor comparison preserves submillisecond order and rejects impossible calendar dates', () => {
  const raw = structuredClone(packageHistoryData.pages[0]); raw.packages[0].updatedAt = '2026-12-09T20:00:00.123457Z';
  assert.equal(projectNativePackageHistory(raw, historyOwner).packages[0].updatedAt, '2026-12-09T20:00:00.123457Z');
  raw.packages[0].updatedAt = '2026-02-31T20:00:00.123456Z'; assert.throws(() => projectNativePackageHistory(raw, historyOwner));
});
