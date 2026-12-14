const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const source = fs.readFileSync(require.resolve('../assets/agent-custom-document-package.js'), 'utf8');
const start = source.indexOf('  function showPackageCreationPending('), end = source.indexOf('\n\n  function bindModalKeyboard', start);
assert.ok(start >= 0 && end > start);
class Element {
  constructor() {this.listeners = {}; this.children = []; this.attributes = {}; this.isConnected = true;}
  setAttribute(name, value) {this.attributes[name] = value;}
  addEventListener(name, callback) {this.listeners[name] = callback;}
  replaceChildren(...children) {this.children = children;}
  click() {return this.listeners.click?.();}
}
function fixture(check) {
  const context = vm.createContext({document: {createElement: () => new Element()}});
  vm.runInContext(source.slice(start, end) + '\nthis.show = showPackageCreationPending;', context);
  const container = new Element(), button = context.show(container, check);
  return {container, button, message: container.children[0]};
}
test('pending creation exposes a saved-status check with no edit/send/copy action or success claim', async () => {
  let checks = 0; const f = fixture(async () => {checks++;});
  assert.equal(f.container.children.length, 2); assert.match(f.message.textContent, /Delivery is unconfirmed/);
  assert.match(f.message.textContent, /contact support/); assert.equal(f.message.attributes['aria-live'], 'polite');
  assert.equal(f.button.textContent, 'Check saved signing attempt');
  await f.button.click(); assert.equal(checks, 1); assert.equal(f.button.disabled, false);
});
test('double checks are suppressed and failures keep an accessible retry without exposing provider details', async () => {
  let release, calls = 0; const f = fixture(() => {calls++; return new Promise(resolve => {release = resolve;});});
  const first = f.button.click(); assert.equal(f.button.disabled, true); await f.button.click(); assert.equal(calls, 1); release(); await first;
  const failed = fixture(async () => {throw Error('PRIVATE provider credentials');}); await failed.button.click();
  assert.match(failed.message.textContent, /attempt is kept/); assert.doesNotMatch(failed.message.textContent, /PRIVATE/); assert.equal(failed.button.disabled, false);
});
