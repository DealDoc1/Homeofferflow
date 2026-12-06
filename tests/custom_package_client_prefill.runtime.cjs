const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
function load(now = 1_000, document = {}) {
  const root = {};
  const clock = { now };
  vm.runInNewContext(source, {
    window: root,
    document,
    Date: { now: () => clock.now },
  });
  return { root, clock };
}

test('account reset removes the package screen, return action and client handoff', () => {
  const removed = [];
  const { root } = load(1_000, {
    getElementById: id => id === 'hofCustomDocumentPackage' ? { remove: () => removed.push('modal') } : null,
    querySelectorAll: () => [{ remove: () => removed.push('return') }],
  });
  root.hofCustomDocumentPackageSelection = { transaction:'buyer', documents:['TXR-1507'] };
  root.hofSetCustomPackageClientPrefill({packageId:'qa',formCode:'TXR-1507',clientNames:['QA Client']});
  root.hofClearCustomDocumentPackage();
  assert.deepEqual(removed, ['modal', 'return']);
  assert.equal(root.hofCustomDocumentPackageSelection, null);
  assert.deepEqual(Array.from(root.hofConsumeCustomPackageClientNames('TXR-1507')), []);
});

test('package name prefill is form scoped and consumed once', () => {
  const { root } = load();
  assert.equal(root.hofSetCustomPackageClientPrefill({
    packageId: 'package-1', formCode: 'TXR-1507', clientNames: ['  Avery Buyer ', 'Jordan Buyer', 'Ignored Client'],
  }), true);
  assert.deepEqual(Array.from(root.hofConsumeCustomPackageClientNames('TXR-1501')), []);
  assert.deepEqual(Array.from(root.hofConsumeCustomPackageClientNames('TXR-1507')), ['Avery Buyer', 'Jordan Buyer']);
  assert.deepEqual(Array.from(root.hofConsumeCustomPackageClientNames('TXR-1507')), []);
});

test('application fills only blank named fields and never carries email or form terms', () => {
  const { root } = load();
  const fields = {
    clientOne: { value: '' },
    clientTwo: { value: 'Agent entered name' },
    clientEmail: { value: '' },
    marketArea: { value: '' },
  };
  const modal = { querySelector: selector => fields[selector.match(/\[name="([^"]+)"\]/)?.[1]] || null };
  root.hofSetCustomPackageClientPrefill({ packageId: 'package-2', formCode: 'TXR-1501', clientNames: ['Casey Client', 'Riley Client'] });
  assert.equal(root.hofApplyCustomPackageClientNames(modal, 'TXR-1501', ['clientOne', 'clientTwo']), 2);
  assert.equal(fields.clientOne.value, 'Casey Client');
  assert.equal(fields.clientTwo.value, 'Agent entered name');
  assert.equal(fields.clientEmail.value, '');
  assert.equal(fields.marketArea.value, '');
});

test('prefill is short lived and accepts only supported forms and client names', () => {
  const { root, clock } = load();
  assert.equal(root.hofSetCustomPackageClientPrefill({ packageId: 'package-3', formCode: 'TXR-1508', clientNames: ['A Client'] }), false);
  assert.equal(root.hofSetCustomPackageClientPrefill({ packageId: 'package-3', formCode: 'TXR-1506', clientNames: [''] }), false);
  root.hofSetCustomPackageClientPrefill({ packageId: 'package-4', formCode: 'TXR-1506', clientNames: ['Morgan Client'] });
  clock.now += 120_001;
  assert.deepEqual(Array.from(root.hofConsumeCustomPackageClientNames('TXR-1506')), []);
});

for (const [code, names] of [['TXR-1101', ['seller_one', 'seller_two']], ['TXR-1102', ['landlord_one', 'landlord_two']]]) {
  test(`${code} prefills only blank names and consumes the handoff`, () => {
    const { root } = load();
    const fields = Object.fromEntries(names.map((name, i) => [name, { value: i ? 'Already entered' : '' }]));
    const modal = { querySelector: selector => fields[selector.match(/\[name="([^"]+)"\]/)?.[1]] || null };
    root.hofSetCustomPackageClientPrefill({ packageId:'listing-qa', formCode:code, clientNames:['QA First', 'QA Second'] });
    root.hofApplyCustomPackageClientNames(modal, code, names);
    assert.equal(fields[names[0]].value, 'QA First');
    assert.equal(fields[names[1]].value, 'Already entered');
    assert.deepEqual(Array.from(root.hofConsumeCustomPackageClientNames(code)), []);
  });
}
