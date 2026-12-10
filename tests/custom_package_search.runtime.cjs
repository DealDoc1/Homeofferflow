const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function filterPackageDocumentOptions(');
const end = source.indexOf('\n\n  function bindModalKeyboard', start);
assert.ok(start >= 0 && end > start, 'package document search must be present');
const helper = source.slice(start, end);

function option(search) {
  return { dataset: { packageSearch: search }, hidden: false, checked: false };
}

function group(...options) {
  return {
    hidden: false,
    options,
    querySelectorAll: selector => selector === '[data-package-document-option]' ? options : [],
  };
}

function filter(groups, query) {
  const choices = { querySelectorAll: selector => selector === '.hof-custom-package-group' ? groups : [] };
  const context = vm.createContext({});
  vm.runInContext(`${helper}\nthis.filterPackageDocumentOptions = filterPackageDocumentOptions;`, context);
  return { result: context.filterPackageDocumentOptions(choices, query), groups };
}

test('search matches form numbers case-insensitively and hides irrelevant groups', () => {
  const representation = group(option('txr-1507 buyer representation'), option('txr-1501 long form'));
  const disclosure = group(option('trec-55-1 seller disclosure'));
  const { result, groups } = filter([representation, disclosure], '  TXR-1507  ');
  assert.deepEqual({ total: result.total, visible: result.visible }, { total: 3, visible: 1 });
  assert.equal(representation.options[0].hidden, false);
  assert.equal(representation.options[1].hidden, true);
  assert.equal(representation.hidden, false);
  assert.equal(disclosure.hidden, true);
  assert.equal(groups.length, 2);
});

test('clearing search restores all document choices without clearing prior selections', () => {
  const first = option('txr-1507 buyer representation');
  first.checked = true;
  const docs = group(first, option('trec-55-1 seller disclosure'));
  filter([docs], 'seller');
  assert.equal(first.hidden, true);
  assert.equal(first.checked, true);
  const { result } = filter([docs], '');
  assert.deepEqual({ total: result.total, visible: result.visible }, { total: 2, visible: 2 });
  assert.equal(first.hidden, false);
  assert.equal(first.checked, true);
});

test('accepts spaced and compact form codes alongside reordered title words', () => {
  const wanted = option('txr-1507 buyer representation');
  const docs = group(wanted, option('txr-1501 buyer representation'));
  for (const query of ['TXR1507', 'representation TXR 1507 buyer', 'buyer TXR-1507']) {
    const { result } = filter([docs], query);
    assert.equal(result.visible, 1);
    assert.equal(wanted.hidden, false);
  }
});

test('search includes unavailable library entries so agents can find what is not ready', () => {
  const docs = group(option('txr-1905 purchase addenda in the library guided preparation is not ready yet'));
  const { result } = filter([docs], 'not ready');
  assert.deepEqual({ total: result.total, visible: result.visible }, { total: 1, visible: 1 });
});
