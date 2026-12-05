const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function showPackageReturnAction(');
const end = source.indexOf('\n\n  function bindModalKeyboard', start);
assert.ok(start >= 0 && end > start, 'saved-package return action must be present');
const helper = source.slice(start, end);

class Element {
  constructor() { this.dataset = {}; this.children = []; this.listeners = {}; this.removed = false; }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  append(...children) { this.children.push(...children); }
  prepend(child) { this.children.unshift(child); }
  remove() { this.removed = true; }
  click() { this.listeners.click?.(); }
}

function setup() {
  const relationships = new Element();
  const seller = new Element();
  const existing = new Element(); existing.dataset.customPackageReturn = 'true';
  relationships.children.push(existing);
  const elements = new Map([
    ['accountPanelRelationships', relationships],
    ['accountPanelSeller', seller],
  ]);
  const document = {
    getElementById: id => elements.get(id) || null,
    querySelectorAll: selector => selector === '[data-custom-package-return]'
      ? [existing, ...relationships.children, ...seller.children]
        .filter(item => item.dataset.customPackageReturn && !item.removed)
      : [],
    createElement: () => new Element(),
  };
  const calls = [];
  const window = { hofOpenCustomDocumentPackage: (...args) => calls.push(args) };
  const context = vm.createContext({ window, document });
  vm.runInContext(`const root = window;\n${helper}\nwindow.showPackageReturnAction = showPackageReturnAction;`, context);
  return { window, calls, relationships, seller, existing };
}

test('return action reopens the saved package and restores its exact draft context', () => {
  const page = setup();
  const button = page.window.showPackageReturnAction('relationships', 'buyer', 'draft-123');
  const action = page.relationships.children[0];
  assert.equal(action['aria-label'], 'Return to saved custom document package');
  assert.equal(action.children[0].textContent.includes('After saving this form'), true);
  assert.equal(action.children[1].textContent, 'Return to saved package');
  assert.equal(button, action.children[1]);
  assert.equal(page.existing.removed, true);
  button.click();
  assert.deepEqual(page.calls, [['buyer', 'draft-123', button]]);
});

test('seller forms place the return action in Listing Tools and unsaved packages add none', () => {
  const page = setup();
  const button = page.window.showPackageReturnAction('seller', 'landlord', 'draft-456');
  assert.equal(page.seller.children[0].children[1], button);
  assert.equal(page.window.showPackageReturnAction('relationships', 'buyer', null), null);
  assert.equal(page.relationships.children.filter(item => item.dataset.customPackageReturn && !item.removed).length, 0);
});
