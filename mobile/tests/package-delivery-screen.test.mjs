import test from 'node:test';
import assert from 'node:assert/strict';
import {createPackageDeliveryScreen} from '../src/packages/package-delivery-screen.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
import {packageDeliveryFixture} from './helpers/package-delivery-fixture.mjs';
const host = (f, props = {}) => packageDetailsHost(f.model, props, createPackageDeliveryScreen);
const checkbox = ui => ui.nodes.find(row => row.props.accessibilityRole === 'checkbox');

test('actual native confirmation shows reviewed documents and signer contacts before explicit consent', async () => {
  const f = packageDeliveryFixture(), ui = host(f, {onClose() {}}); await ui.flush();
  assert.match(ui.text, /Confirm package signatures/); assert.match(ui.text, /Buyer\/Tenant Representation Agreement/);
  assert.match(ui.text, /Signer/); assert.match(ui.text, /signer@example.com/); assert.match(ui.text, /same time/);
  assert.equal(checkbox(ui).props.accessibilityState.checked, false); assert.equal(ui.button('Send to these signers').props.disabled, true);
  checkbox(ui).props.onPress(); ui.render(); assert.equal(ui.button('Send to these signers').props.disabled, false);
  await ui.button('Send to these signers').props.onPress(); ui.render(); assert.equal(ui.button('Send to these signers'), undefined);
  assert.match(ui.text, /saved as sent/); assert.ok(ui.button('Check saved signing attempt')); ui.unmount();
});

test('uncertain and unsent screens expose Check and Close without Send or Retry', async () => {
  for (const attempt of ['draft', 'unknown']) {
    const f = packageDeliveryFixture(); f.flags.attempt = attempt; const ui = host(f); await ui.flush();
    assert.equal(checkbox(ui), undefined); assert.equal(ui.button('Send to these signers'), undefined);
    assert.ok(ui.button('Check saved signing attempt')); assert.ok(ui.button('Close')); assert.equal(ui.button('Back to document review'), undefined);
    assert.doesNotMatch(ui.text, /PRIVATE|https?:|Retry this/); ui.unmount();
  }
});

test('StrictMode replay preserves the account scope and never prechecks consent', async () => {
  const f = packageDeliveryFixture(), ui = host(f); ui.replay(); await ui.flush();
  assert.equal(f.model.isCurrent(), true); assert.equal(checkbox(ui).props.accessibilityState.checked, false);
  f.flags.current = false; ui.render(); assert.equal(ui.nodes.length, 0); ui.unmount();
});

test('hardware back returns to review before Send and stays disabled while Send is pending', async () => {
  const f = packageDeliveryFixture(), ui = host(f); await ui.flush(); ui.back(); assert.equal(ui.closed(), 1);
  let release; f.flags.onRequest = body => body.action === 'send_native_document_package' ? new Promise(resolve => {release = resolve;}) : undefined;
  checkbox(ui).props.onPress(); ui.render(); const send = ui.button('Send to these signers').props.onPress();
  await new Promise(resolve => setImmediate(resolve)); ui.render(); assert.equal(ui.button('Close').props.disabled, true);
  ui.back(); assert.equal(ui.closed(), 1); release(); await send; ui.unmount();
});
