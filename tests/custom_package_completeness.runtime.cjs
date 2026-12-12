const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('      const updateCheck = () => {');
const end = source.indexOf('\n      const loadPreparedForms', start);
assert.ok(start >= 0 && end > start);

function controls(codes, selectedIndices, validated = false, candidates = null) {
  const context = vm.createContext({
    candidates: candidates || [{ formCode: 'TXR-1507' }, { formCode: 'TXR-1506' }, { formCode: 'TXR-1507' }],
    prepareForms: codes.map(code => ({ item: { code, name: code === 'TXR-1506' ? 'Consumer notice' : 'Representation agreement' } })),
    candidatesEl: { querySelectorAll: () => selectedIndices.map(index => ({ dataset: { candidateIndex: String(index) } })) },
    checkButton: {}, previewButton: {}, checkStatus: { textContent: '' }, validated,
  });
  const helper = source.slice(source.indexOf('  function preparedCandidateCodes('), source.indexOf('  function validateCustomPackageClientParties('));
  vm.runInContext(helper + source.slice(start, end) + '\nupdateCheck();', context);
  return context;
}

test('missing selected form disables checking and identifies what still needs preparation', () => {
  const empty = controls(['TXR-1507', 'TXR-1506'], []);
  assert.equal(empty.checkButton.disabled, true);
  assert.match(empty.checkStatus.textContent, /Representation agreement; Consumer notice/);
  const partial = controls(['TXR-1507', 'TXR-1506'], [0]);
  assert.equal(partial.checkButton.disabled, true);
  assert.match(partial.checkStatus.textContent, /Still needed: Consumer notice/);
  assert.match(partial.checkStatus.textContent, /edit the document selection/);
  assert.equal(partial.previewButton.hidden, true);
});

test('one saved bundle can cover both forms but cannot be selected with a duplicate notice', () => {
  const candidates = [
    { formCode: 'TXR-1507', documentCodes: ['TXR-1507', 'TXR-1506', 'IABS'] },
    { formCode: 'TXR-1506', documentCodes: ['TXR-1506'] },
  ];
  assert.equal(controls(['TXR-1507', 'TXR-1506'], [0], false, candidates).checkButton.disabled, false);
  assert.equal(controls(['TXR-1507', 'TXR-1506'], [0, 1], false, candidates).checkButton.disabled, true);
});

test('complete selection enables checking but duplicate drafts cannot stand in for a missing type', () => {
  assert.equal(controls(['TXR-1507', 'TXR-1506'], [0, 1]).checkButton.disabled, false);
  assert.equal(controls(['TXR-1507', 'TXR-1506'], [0, 2]).checkButton.disabled, true);
  assert.equal(controls(['TXR-1507', 'TXR-1506'], [0, 1, 2]).checkButton.disabled, true);
  assert.equal(controls([], []).checkButton.disabled, true);
});

test('a single selected signable form works and completed validation exposes signer review', () => {
  assert.equal(controls(['TXR-1506'], [1]).checkButton.disabled, false);
  const checked = controls(['TXR-1507', 'TXR-1506'], [0, 1], true);
  assert.equal(checked.checkButton.disabled, true);
  assert.equal(checked.checkButton.textContent, 'Forms checked');
  assert.equal(checked.previewButton.hidden, false);
});
