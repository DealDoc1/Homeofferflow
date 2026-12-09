const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../assets/agent-custom-document-package.js'), 'utf8');

class Element {
  constructor() { this.listeners = {}; this.hidden = false; this.disabled = false; this.isConnected = true; }
  addEventListener(type, handler) { this.listeners[type] = handler; }
  focus() { this.document.activeElement = this; }
  getClientRects() { return [1]; }
  closest() { return null; }
  matches() { return false; }
  remove() { this.isConnected = false; }
}

async function setup() {
  const document = {
    activeElement: null,
    getElementById: () => null,
    body: { appendChild() {} },
  };
  class HtmlElement extends Element {
    constructor() { super(); this.document = document; }
  }
  const origin = new HtmlElement();
  const dialog = new HtmlElement();
  const transactionButtons = Array.from({ length: 4 }, () => new HtmlElement());
  const closeButton = new HtmlElement();
  dialog.querySelectorAll = selector => selector === 'button:not(:disabled), input:not(:disabled), summary'
    ? [...transactionButtons, closeButton] : [];
  const chooser = new HtmlElement();
  chooser.querySelector = selector => selector === '[role="dialog"]' ? dialog
    : selector === '[data-package-close]' ? closeButton
      : selector === '[data-package-transaction]' ? transactionButtons[0] : null;
  chooser.querySelectorAll = selector => selector === '[data-package-transaction]' ? transactionButtons : [];
  document.createElement = () => chooser;
  document.activeElement = origin;
  const root = {};
  vm.runInNewContext(source, { window: root, document, HTMLElement: HtmlElement });
  const modal = await root.hofOpenCustomDocumentPackage(undefined, null, origin);
  return { modal, dialog, origin, transactionButtons, closeButton, document };
}

function keydown(dialog, key, shiftKey = false) {
  let prevented = false;
  dialog.listeners.keydown({ key, shiftKey, preventDefault() { prevented = true; } });
  return prevented;
}

test('transaction picker traps forward and reverse Tab at its edges', async () => {
  const { dialog, transactionButtons, closeButton, document } = await setup();
  transactionButtons[0].focus();
  assert.equal(keydown(dialog, 'Tab', true), true);
  assert.equal(document.activeElement, closeButton);

  closeButton.focus();
  assert.equal(keydown(dialog, 'Tab'), true);
  assert.equal(document.activeElement, transactionButtons[0]);
});

test('transaction picker uses clear role and transaction labels', async () => {
  const { modal } = await setup();
  assert.match(modal.innerHTML, /Buyer purchase/);
  assert.match(modal.innerHTML, /Seller sale/);
  assert.match(modal.innerHTML, /Tenant representation/);
  assert.match(modal.innerHTML, /Landlord lease/);
});

test('focus wraps to a visible summary and skips collapsed or inert controls', async () => {
  const { dialog, transactionButtons, closeButton, document } = await setup();
  const [inert, collapsed, summary] = transactionButtons;
  inert.closest = selector => selector.includes('[inert]') ? inert : null;
  collapsed.matches = selector => selector.includes('details:not([open])');
  dialog.querySelectorAll = () => [inert, collapsed, summary, closeButton];
  closeButton.focus();
  assert.equal(keydown(dialog, 'Tab'), true);
  assert.equal(document.activeElement, summary);
  assert.equal(keydown(dialog, 'Tab', true), true);
  assert.equal(document.activeElement, closeButton);
});

test('transaction picker Escape closes it and restores focus to its dashboard entry', async () => {
  const { modal, dialog, origin, document } = await setup();
  assert.equal(keydown(dialog, 'Escape'), true);
  assert.equal(modal.isConnected, false);
  assert.equal(document.activeElement, origin);
});
