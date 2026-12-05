const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function showPackageDraftSaveConflict(');
const end = source.indexOf('\n\n  async function loadCustomPackageStartupData', start);
assert.ok(start >= 0 && end > start, 'saved-package conflict recovery helper must be present');
const helper = source.slice(start, end);

class Element {
  constructor(tagName) { this.tagName = tagName; this.attributes = {}; this.listeners = {}; this.children = []; this.dataset = {}; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  append(...children) { children.forEach(child => { child.parent = this; this.children.push(child); }); }
  appendChild(child) { child.parent = this; this.children.push(child); }
  querySelector(selector) { return selector === '[data-package-save-conflict]' ? this.children.find(child => child.dataset.packageSaveConflict) || null : null; }
  replaceWith(replacement) { if (!this.parent) return; const index = this.parent.children.indexOf(this); this.parent.children[index] = replacement; replacement.parent = this.parent; }
  click() { return this.listeners.click?.(); }
}

test('stale package save explains the overwrite risk and explicitly reloads the same saved draft', async () => {
  const context = vm.createContext({ document: { createElement: tag => new Element(tag) } });
  vm.runInContext(`${helper}\nthis.showConflict = showPackageDraftSaveConflict;`, context);
  const container = new Element('section');
  let reloads = 0;
  context.showConflict(container, () => { reloads += 1; });

  const [region] = container.children;
  assert.equal(region.dataset.packageSaveConflict, 'true');
  assert.match(region.children[0].textContent, /Your edits are still on this screen/);
  assert.match(region.children[0].textContent, /Reloading will replace them/);
  assert.equal(region.children[0].attributes.role, 'status');
  assert.equal(region.children[0].attributes['aria-live'], 'polite');
  assert.equal(region.children[1].textContent, 'Reload latest saved package');
  await region.children[1].click();
  assert.equal(reloads, 1);

  context.showConflict(container, () => { reloads += 1; });
  assert.equal(container.children.length, 1, 'repeated conflicts must not duplicate recovery controls');
});
