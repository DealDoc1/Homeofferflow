const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function packageDocumentEligibility(');
const end = source.indexOf('\n\n  function showRecentPackageLoadError', start);
assert.ok(start >= 0 && end > start, 'full-library availability rules must be present');
const helper = source.slice(start, end);
const context = vm.createContext({
  transactionLabels: {
    buyer: 'Buyer purchase', seller: 'Seller sale',
    tenant: 'Tenant representation', landlord: 'Landlord lease',
  },
});
vm.runInContext(`${helper}\nthis.packageDocumentEligibility = packageDocumentEligibility;`, context);

test('transaction-mismatched library forms remain visible but cannot be selected', () => {
  const status = context.packageDocumentEligibility({
    code: 'TREC-55-1', availability: 'ready', transactions: ['seller'], requires: [],
  }, 'buyer', 'unavailable');
  assert.equal(status.fitsTransaction, false);
  assert.equal(status.enabled, false);
  assert.equal(status.details, 'For Seller sale');
});

test('ready forms can be selected only for a matching transaction', () => {
  const status = context.packageDocumentEligibility({
    code: 'TXR-1507', availability: 'ready', transactions: ['buyer', 'tenant'], requires: [],
  }, 'tenant', 'unavailable');
  assert.equal(status.enabled, true);
  assert.equal(status.details, 'Available in its current workflow');
});

test('a dependent disclosure is disabled until its required parent form is selected', () => {
  const item = { code: 'TREC-61-0', availability: 'ready', transactions: ['seller'], requires: ['TREC-55-1'] };
  const missing = context.packageDocumentEligibility(item, 'seller', 'unavailable', []);
  assert.equal(missing.baseEnabled, true);
  assert.equal(missing.enabled, false);
  assert.equal(missing.details, 'Requires TREC-55-1 in the same package');
  const ready = context.packageDocumentEligibility(item, 'seller', 'unavailable', ['TREC-55-1']);
  assert.equal(ready.enabled, true);
});

test('source-only forms stay listed but cannot be selected', () => {
  const status = context.packageDocumentEligibility({
    code: 'TXR-1101', availability: 'source_only', transactions: ['seller'], requires: [],
  }, 'seller', 'unavailable');
  assert.equal(status.fitsTransaction, true);
  assert.equal(status.enabled, false);
  assert.equal(status.details, 'In the library; guided preparation is not ready yet');
});

test('landlord rental disclosures stay visible with a precise not-ready state', () => {
  for (const code of ['TXR-2008', 'TXR-2015']) {
    const status = context.packageDocumentEligibility({
      code, availability: 'release_candidate', transactions: ['landlord'], requires: [],
    }, 'landlord', 'unavailable');
    assert.equal(status.fitsTransaction, true, code);
    assert.equal(status.enabled, false, code);
    assert.equal(status.details, 'Being verified; not available to prepare yet', code);
  }
});

test('IABS is selectable as an information-only appendix after profile setup', () => {
  const item = { code: 'IABS', availability: 'agent_profile', transactions: ['buyer', 'seller', 'tenant', 'landlord'], requires: [] };
  const unavailable = context.packageDocumentEligibility(item, 'buyer', 'needs_setup');
  const available = context.packageDocumentEligibility(item, 'buyer', 'available');
  assert.equal(unavailable.enabled, false);
  assert.equal(available.enabled, true);
  assert.match(available.details, /Information only/);
});

test('released standalone workflows are reachable separately without promising package support', () => {
  for (const code of ['TXR-1101', 'TXR-1102', 'TREC-55-1', 'TREC-61-0']) {
    const status = context.packageDocumentEligibility({
      code, availability: 'ready', package_mode: 'separate_only', transactions: ['seller'], requires: [],
    }, 'seller', 'available');
    assert.equal(status.baseEnabled, false);
    assert.equal(status.enabled, false);
    assert.match(status.details, /Available separately/);
  }
});

test('an unavailable separate-workflow opener preserves the current screen and selections', () => {
  const begin = source.indexOf('  function openForm(');
  const end = source.indexOf('\n\n  root.hofOpenCustomDocumentPackage', begin);
  assert.ok(begin >= 0 && end > begin);
  const state = { removed: false, message: '' };
  const ctx = vm.createContext({ openers: { 'TXR-1101': ['missingOpener', 'relationships'] }, root: {} });
  vm.runInContext(`${source.slice(begin, end)}\nthis.openForm = openForm;`, ctx);
  ctx.openForm({ remove: () => { state.removed = true; },
    querySelector: () => ({ set textContent(value) { state.message = value; } }) },
    'seller', { code: 'TXR-1101', name: 'Seller listing' }, null, null);
  assert.equal(state.removed, false);
  assert.match(state.message, /choices are still here/);
});
