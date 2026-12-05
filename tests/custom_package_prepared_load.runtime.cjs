const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function showPreparedPackageFormsLoadError(');
const end = source.indexOf('\n\n  function bindModalKeyboard', start);
assert.ok(start >= 0 && end > start, 'prepared-form recovery action must be present');
const helper = source.slice(start, end);

class Element {
  constructor() { this.attributes = {}; this.listeners = {}; this.children = []; this.hidden = true; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  replaceChildren(...children) { this.children = children; }
  click() { return this.listeners.click?.(); }
}

test('prepared-form lookup failure preserves the package and offers an accessible retry', async () => {
  const nodes = [];
  const document = { createElement: () => { const node = new Element(); nodes.push(node); return node; } };
  const context = vm.createContext({ document });
  vm.runInContext(`${helper}\nthis.showPreparedPackageFormsLoadError = showPreparedPackageFormsLoadError;`, context);
  const container = new Element();
  let retriedWith = null;
  const recovery = context.showPreparedPackageFormsLoadError(container, 'Saved forms could not be loaded. Your package and drafts have not changed.', async button => {
    button.disabled = true;
    button.textContent = 'Loading saved forms…';
    retriedWith = button;
  });

  assert.equal(container.children.length, 2);
  assert.equal(recovery, container.children[1]);
  assert.match(container.children[0].textContent, /package and drafts have not changed/);
  assert.equal(container.children[0].attributes.role, 'status');
  assert.equal(container.children[0].attributes['aria-live'], 'polite');
  assert.equal(container.children[1].textContent, 'Try loading saved forms again');
  await container.children[1].click();
  assert.equal(retriedWith, container.children[1]);
  assert.equal(retriedWith.disabled, true);
  assert.equal(retriedWith.textContent, 'Loading saved forms…');
});

test('last-updated labels distinguish drafts and omit invalid or missing timestamps', () => {
  const label = vm.runInNewContext(helper + '\npreparedFormUpdatedLabel;');
  const first = label('2026-11-10T15:10:14Z');
  const second = label('2026-11-10T15:10:15Z');
  assert.match(first, /Updated/);
  assert.notEqual(first, second);
  for (const value of [undefined, null, '', 'invalid', 0]) assert.equal(label(value), '');
});

test('prepared-form lookup times out, clears its timer, and distinguishes an empty list', async () => {
  let expire, clearCount = 0, mode = 'stall';
  const load = vm.runInNewContext(helper + '\nfetchPreparedPackageDrafts;', {
    AbortController,
    root: {
      setTimeout(callback, delay) { assert.equal(delay, 30000); expire = callback; return 1; },
      clearTimeout(timer) { assert.equal(timer, 1); clearCount++; },
    },
    api: async (action, _, signal) => {
      assert.equal(action, 'list_agent_document_package_prepared_drafts');
      if (mode === 'stall') return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
      return mode === 'empty' ? {drafts: []} : {};
    },
  });
  const stalled = load();
  expire();
  await assert.rejects(stalled, {name: 'AbortError'});
  mode = 'invalid';
  await assert.rejects(load(), /response was incomplete/);
  mode = 'empty';
  assert.deepEqual(await load(), []);
  assert.equal(clearCount, 3);
});
