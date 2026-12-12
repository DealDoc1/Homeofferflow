const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function customPackageStatusForSignWell(');
const end = source.indexOf('\n\n  function bindModalKeyboard', start);
assert.ok(start >= 0 && end > start, 'custom package signing status mapping must be present');
const helper = source.slice(start, end);
const context = vm.createContext({});
vm.runInContext(`${helper}\nthis.customPackageStatusForSignWell = customPackageStatusForSignWell;`, context);

test('provider statuses map to safe saved custom package lifecycle states', () => {
  assert.equal(context.customPackageStatusForSignWell('Buyer Signatures Complete'), 'signed');
  for (const status of ['Declined', 'Expired', 'Cancelled']) {
    assert.equal(context.customPackageStatusForSignWell(status), 'void');
  }
  assert.equal(context.customPackageStatusForSignWell('Draft - not sent'), 'draft');
  for (const status of ['Awaiting Buyer Signature', 'Viewed', 'Partially Signed']) {
    assert.equal(context.customPackageStatusForSignWell(status), 'sent');
  }
});
