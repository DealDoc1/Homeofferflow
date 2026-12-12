const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function showRecentPackageLoadError(');
const end = source.indexOf('\n\n  function bindModalKeyboard', start);
assert.ok(start >= 0 && end > start, 'saved-package recovery action must be present');
const helper = source.slice(start, end);

class Element {
  constructor() { this.attributes = {}; this.listeners = {}; this.children = []; this.hidden = true; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  replaceChildren(...children) { this.children = children; }
  click() { return this.listeners.click?.(); }
}

test('saved-package list failure explains drafts are unchanged and keeps a retry action', async () => {
  const nodes = [];
  const document = { createElement: () => { const node = new Element(); nodes.push(node); return node; } };
  const context = vm.createContext({ document });
  vm.runInContext(`${helper}\nthis.showRecentPackageLoadError = showRecentPackageLoadError;`, context);
  const container = new Element();
  let retries = 0;
  context.showRecentPackageLoadError(container, async button => { retries += 1; button.disabled = true; });

  assert.equal(container.hidden, false);
  assert.match(container.children[0].textContent, /Your drafts have not changed/);
  assert.match(container.children[0].textContent, /still choose documents/);
  assert.equal(container.children[0].attributes.role, 'status');
  assert.equal(container.children[0].attributes['aria-live'], 'polite');
  assert.equal(container.children[1].textContent, 'Try loading saved packages again');
  await container.children[1].click();
  assert.equal(retries, 1);
  assert.equal(container.children[1].disabled, true);
});
