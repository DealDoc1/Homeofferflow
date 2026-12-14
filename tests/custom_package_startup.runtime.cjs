const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  async function loadCustomPackageStartupData(');
const end = source.indexOf('\n\n  function bindModalKeyboard', start);
assert.ok(start >= 0 && end > start, 'parallel package startup helper must be present');
const helper = source.match(/  const signatureStatusOnly = [^\n]+/)[0] + '\n' + source.slice(start, end);

function setup() {
  const context = vm.createContext({ Promise });
  vm.runInContext(`${helper}\nthis.loadCustomPackageStartupData = loadCustomPackageStartupData;`, context);
  return context.loadCustomPackageStartupData;
}

test('package startup finishes while the recent list is still loading', {timeout:1000}, async () => {
  const startup = setup();
  const started = [];
  const resolvers = {};
  const load = label => () => {
    started.push(label);
    return new Promise(resolve => { resolvers[label] = resolve; });
  };

  const result = startup(load('catalog'), load('draft'), load('recent'));
  assert.deepEqual(started, ['recent', 'draft']);
  resolvers.draft({draft:{status:'draft'}});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(started, ['recent', 'draft', 'catalog']);
  resolvers.catalog('catalog data');
  assert.deepEqual(Array.from(await result), ['catalog data', {draft:{status:'draft'}}]);
  resolvers.recent('recent data');
});

test('sent, signed and ended packages do not need the catalog', async () => {
  const startup = setup();
  for (const status of ['sent', 'signed', 'void']) {
    const saved = {draft:{status}};
    const [catalog, result] = await startup(
      () => assert.fail('Status-only package requested the catalog'),
      async () => saved,
      () => new Promise(() => {}),
    );
    assert.equal(catalog, null);
    assert.equal(result, saved);
  }
});

test('unconfirmed package creation can reopen without catalog availability or a preparation request', async () => {
  const startup = setup(), saved = {draft: {status: 'draft', creationPending: true}};
  const [catalog, result] = await startup(() => assert.fail('pending creation requested the catalog'), async () => saved, async () => {});
  assert.equal(catalog, null); assert.equal(result, saved);
});
