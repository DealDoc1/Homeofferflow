const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function showIabsProfileRetry(container, retry) {');
const end = source.indexOf('\n\n  function showRecentPackageLoadError', start);
assert.ok(start >= 0 && end > start, 'IABS retry helper must be present');

function element(tagName) {
  return {
    tagName, children: [], listeners: {}, disabled: false, isConnected: true,
    appendChild(child) { this.children.push(child); return child; },
    prepend(child) { this.children.unshift(child); return child; },
    addEventListener(name, listener) { this.listeners[name] = listener; },
    async click() { return this.listeners.click?.(); },
  };
}

test('failed IABS status retry restores the action without losing the picker', async () => {
  let retries = 0;
  let resolveRetry;
  const context = vm.createContext({ document: { createElement: element } });
  context.root = {};
  vm.runInContext(`${source.slice(start, end)}\nthis.showIabsProfileRetry = showIabsProfileRetry; this.focusIabsAfterStatusRefresh = focusIabsAfterStatusRefresh;`, context);

  const container = element('section');
  const button = context.showIabsProfileRetry(container, () => {
    retries += 1;
    return new Promise(resolve => { resolveRetry = resolve; });
  });
  assert.equal(button.textContent, 'Retry IABS check');
  const pending = button.click();
  assert.equal(button.disabled, true);
  assert.equal(button.textContent, 'Checking…');
  resolveRetry(false);
  await pending;
  assert.equal(retries, 1);
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, 'Retry IABS check');
  assert.match(container.children[0].children[0].textContent, /prepare other documents while you retry/i);
});

test('successful IABS status refresh returns keyboard focus to a relevant picker control', () => {
  const focused = [];
  const makeControl = name => ({ focus: options => focused.push([name, options]) });
  const iabs = makeControl('iabs');
  const action = makeControl('action');
  const fallback = makeControl('continue');
  const choices = {
    querySelector: selector => selector === 'input[value="IABS"]' ? iabs : action,
  };
  const context = vm.createContext({ document: { createElement: element } });
  context.root = {};
  vm.runInContext(`${source.slice(start, end)}\nthis.focusIabsAfterStatusRefresh = focusIabsAfterStatusRefresh;`, context);

  assert.equal(context.focusIabsAfterStatusRefresh(choices, 'available', fallback), true);
  assert.equal(context.focusIabsAfterStatusRefresh(choices, 'needs_setup', fallback), true);
  assert.deepEqual(JSON.stringify(focused), JSON.stringify([
    ['iabs', { preventScroll: true }],
    ['action', { preventScroll: true }],
  ]));
});
