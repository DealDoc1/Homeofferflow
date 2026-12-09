const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function createCustomPackageRequestId(');
const end = source.indexOf('\n\n  async function loadCustomPackageStartupData', start);
assert.ok(start >= 0 && end > start, 'custom-package idempotency helpers must be present');
const helpers = source.slice(start, end);
const context = vm.createContext({});
vm.runInContext(`const root = {}; ${helpers}\nthis.createAttempt = customPackageCreateAttempt;\nthis.createRequestId = createCustomPackageRequestId;`, context);

test('a retry reuses its request key only while the package payload is unchanged', () => {
  let nextId = 0;
  const makeId = () => `attempt-${++nextId}`;
  const payload = { transaction: 'buyer', documents: ['TXR-1507'], clientInfo: { parties: [{ name: 'Jordan Buyer' }] } };
  const first = context.createAttempt(payload, null, makeId);
  const retry = context.createAttempt({ ...payload }, first, makeId);
  const changed = context.createAttempt({ ...payload, documents: ['TXR-1501'] }, retry, makeId);
  assert.equal(first.id, 'attempt-1');
  assert.equal(retry.id, first.id);
  assert.equal(changed.id, 'attempt-2');
  assert.notEqual(changed.fingerprint, first.fingerprint);
  assert.equal(nextId, 2);
});

test('request IDs use secure browser UUID support with a secure random fallback', () => {
  assert.equal(context.createRequestId({ randomUUID: () => 'fixed-uuid' }), 'fixed-uuid');
  const generated = context.createRequestId({ getRandomValues: value => { value.fill(0); return value; } });
  assert.match(generated, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
});
