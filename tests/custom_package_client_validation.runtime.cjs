const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function validateCustomPackageClientParties(');
const end = source.indexOf('\n  let pendingClientPrefill', start);
assert.ok(start >= 0 && end > start, 'client contact preflight must be present');
const context = vm.createContext({});
vm.runInContext(`${source.slice(start, end)}\nthis.validate = validateCustomPackageClientParties;`, context);
const validate = values => JSON.parse(JSON.stringify(context.validate(values)));

test('valid contact sets allow one or two named clients with distinct valid emails', () => {
  assert.deepEqual(validate([{ name: '  Jamie   Seller ', email: ' JAMIE@example.test ' }]), { valid: true });
  assert.deepEqual(validate([
    { name: 'Jamie Seller', email: 'jamie@example.test' },
    { name: 'Alex Seller', email: 'alex@example.test' },
  ]), { valid: true });
});

test('missing names and malformed emails focus the field that needs attention', () => {
  assert.deepEqual(validate([{ name: ' ', email: 'jamie@example.test' }]), {
    valid: false, index: 0, field: 'clientName', message: 'Enter each client’s full name (180 characters or fewer).',
  });
  assert.deepEqual(validate([{ name: 'Jamie Seller', email: 'not-an-email' }]), {
    valid: false, index: 0, field: 'clientEmail', message: 'Enter a valid email address for each client.',
  });
});

test('duplicate client names and email addresses are rejected before saving', () => {
  assert.equal(validate([
    { name: 'Jamie Seller', email: 'jamie@example.test' },
    { name: '  jamie   seller ', email: 'other@example.test' },
  ]).field, 'clientName');
  assert.equal(validate([
    { name: 'Jamie Seller', email: 'jamie@example.test' },
    { name: 'Alex Seller', email: ' JAMIE@EXAMPLE.TEST ' },
  ]).field, 'clientEmail');
});

test('unsupported client counts and overlong details are rejected', () => {
  assert.equal(validate([]).message, 'Add one or two clients to this package.');
  assert.equal(validate([
    { name: 'Jamie Seller', email: 'jamie@example.test' },
    { name: 'Alex Seller', email: 'alex@example.test' },
    { name: 'Morgan Seller', email: 'morgan@example.test' },
  ]).valid, false);
  assert.equal(validate([{ name: 'J'.repeat(181), email: 'jamie@example.test' }]).field, 'clientName');
});
