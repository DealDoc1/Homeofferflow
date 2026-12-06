const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const source = fs.readFileSync(require.resolve('../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function preparedPackageSigningAvailability(');
const end = source.indexOf('  function preparedCandidateCodes(', start);
assert.ok(start >= 0 && end > start);
const availability = vm.runInNewContext(source.slice(start,end) + '\npreparedPackageSigningAvailability;');

test('available and same-package forms can be selected while preserving existing client compatibility', () => {
  assert.equal(availability({signingAvailability:'available'}).enabled, true);
  assert.equal(availability({}).enabled, true);
  const own = availability({signingAvailability:'this_package'});
  assert.equal(own.enabled, true);
  assert.match(own.note, /this package/);
});
test('forms claimed elsewhere are disabled with an actionable explanation', () => {
  const other = availability({signingAvailability:'other_request'});
  assert.equal(other.enabled, false);
  assert.match(other.note, /another signature request/);
  assert.match(other.note, /Prepare a new copy/);
});
test('explicit unknown or malformed availability never enables selection', () => {
  for (const value of ['future_state', '', null, 0, false, {}]) {
    const result = availability({signingAvailability:value});
    assert.equal(result.enabled, false);
    assert.match(result.note, /could not be confirmed/);
  }
});
test('prepared-form requests carry only the current package context', async () => {
  const begin = source.indexOf('  async function fetchPreparedPackageDrafts(');
  const end = source.indexOf('\n\n  function showPackageDraftSaveConflict', begin);
  const requests = [];
  const load = vm.runInNewContext(source.slice(begin,end) + '\nfetchPreparedPackageDrafts;', {
    readPackageData: async (...args) => { requests.push(args); return { drafts: [] }; },
  });
  await load('owned-package');
  assert.equal(requests[0][0], 'list_agent_document_package_prepared_drafts');
  assert.equal(JSON.stringify(requests[0][1]), JSON.stringify({packageId:'owned-package'}));
  await load();
  assert.equal(JSON.stringify(requests[1][1]), '{}');
});
