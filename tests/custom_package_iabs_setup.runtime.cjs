const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function showIabsProfileSetup(container, close) {');
const end = source.indexOf('\n\n  function showRecentPackageLoadError', start);
assert.ok(start >= 0 && end > start, 'IABS profile shortcut helper must be present');

function element(tagName) {
  return {
    tagName, children: [], listeners: {},
    appendChild(child) { this.children.push(child); return child; },
    prepend(child) { this.children.unshift(child); return child; },
    addEventListener(name, listener) { this.listeners[name] = listener; },
    click() { this.listeners.click?.(); },
  };
}

test('IABS setup shortcut closes the package and opens then focuses My IABS', () => {
  const events = [];
  const timers = [];
  const input = { focus: options => events.push(['focus', options]) };
  const card = { scrollIntoView: options => events.push(['scroll', options]) };
  const context = vm.createContext({
    document: {
      createElement: element,
      getElementById: id => id === 'agentIabsFile' ? input : id === 'agentIabsProfileCard' ? card : null,
    },
    setTimeout: callback => timers.push(callback),
  });
  context.root = {
    showAccountTab: tab => events.push(['tab', tab]),
    setTimeout: callback => timers.push(callback),
  };
  vm.runInContext(`${source.slice(start, end)}\nthis.showIabsProfileSetup = showIabsProfileSetup;`, context);

  const container = element('section');
  const button = context.showIabsProfileSetup(container, () => events.push(['close']));
  assert.equal(button.textContent, 'Open My IABS profile');
  assert.match(container.children[0].children[0].textContent, /brokerage-approved PDF under My IABS/);
  button.click();
  assert.deepEqual(events, [['close'], ['tab', 'profile']]);
  assert.equal(timers.length, 1);
  timers.shift()();
  assert.equal(JSON.stringify(events.slice(-2)), JSON.stringify([
    ['scroll', { behavior: 'smooth', block: 'center' }],
    ['focus', { preventScroll: true }],
  ]));
});
