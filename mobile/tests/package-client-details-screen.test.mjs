import test from 'node:test';
import assert from 'node:assert/strict';
import {createPackageClientDetails} from '../src/packages/package-client-details.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
import {nativePackageRuntimeFixture} from './helpers/native-package-runtime-fixture.mjs';
import {owner, reference, key, packageRow} from './helpers/package-create-recovery-fixture.mjs';
function fixture(props) {
  const f = nativePackageRuntimeFixture(), model = createPackageClientDetails({userId: owner, selection: {transaction: 'buyer', documents: ['TXR-1507']}, session: f.session()});
  return {...f, model, ui: packageDetailsHost(model, props)};
}
const enter = ui => {ui.input('Client 1 legal name').props.onChangeText('QA Buyer'); ui.input('Client 1 email').props.onChangeText('qa@example.test'); ui.render();};
test('actual client screen supports continuous typing with stable fields and white text on navy', async () => {
  const f = fixture(), ui = f.ui; await ui.flush();
  const first = ui.input('Client 1 legal name'); assert.equal(first.props.style.color, '#ffffff');
  for (const value of ['Q', 'QA', 'QA Buyer']) {ui.input('Client 1 legal name').props.onChangeText(value); ui.render(); assert.equal(ui.input('Client 1 legal name').props.value, value); assert.equal(ui.input('Client 1 legal name').key, first.key);}
  assert.equal(ui.input('Client 1 email').props.keyboardType, 'email-address');
  ui.button('Add a second client').props.onPress(); ui.render(); assert.ok(ui.input('Client 2 email'));
  ui.button('Remove second client').props.onPress(); ui.render(); assert.equal(ui.input('Client 2 email'), undefined);
  assert.equal(ui.address().props.inputProps.style.color, '#ffffff');
  ui.address().props.onSelecting(true); ui.render(); assert.equal(ui.button('Review client details').props.disabled, true);
  ui.address().props.onSelecting(false); ui.render(); assert.equal(ui.button('Review client details').props.disabled, false); ui.unmount();
});
test('screen requires server review then explicit save; only explicit Continue acknowledges the saved reference', async () => {
  let opened = 0; const f = fixture({onContinue: () => opened++}), ui = f.ui; await ui.flush(); enter(ui);
  assert.equal(ui.button('Save package draft'), undefined); await ui.button('Review client details').props.onPress(); ui.render();
  assert.match(ui.text, /Review client details/); assert.match(ui.text, /QA Buyer/); assert.match(ui.text, /Complete each document/);
  assert.equal(f.ids(), 0); await ui.button('Save package draft').props.onPress(); ui.render();
  assert.match(ui.text, /Saved document package/); assert.match(ui.text, /No invitations were sent/); assert.equal(opened, 0);
  assert.equal(f.values.get(key), reference); await ui.button('Continue to document preparation').props.onPress(); ui.render();
  assert.equal(opened, 1); assert.equal(f.values.has(key), false); assert.equal(ui.button('Continue to document preparation').props.disabled, true); ui.unmount();
});
test('validation and lost-response errors stay in the footer; uncertain save has only a recovery action', async () => {
  const f = fixture(), ui = f.ui; await ui.flush(); await ui.button('Review client details').props.onPress(); ui.render();
  assert.ok(ui.nodes.some(n => n.props.accessibilityLiveRegion === 'polite' && /name/i.test(String(n.props.children)))); enter(ui);
  await ui.button('Review client details').props.onPress(); f.flags.lost = true; f.flags.failReadAfterWrite = true; ui.render();
  await ui.button('Save package draft').props.onPress(); ui.render(); assert.equal(ui.button('Save package draft'), undefined);
  assert.equal(ui.input('Client 1 legal name'), undefined); assert.match(ui.text, /could not be confirmed/); assert.ok(ui.button('Check saved package'));
  f.flags.failReadAfterWrite = false; await ui.button('Check saved package').props.onPress(); ui.render(); assert.match(ui.text, /QA Buyer/); ui.unmount();
});
test('Back protects unsaved entries, leaves saved recovery intact and respects stale confirmation callbacks', async () => {
  const f = fixture(), ui = f.ui; await ui.flush(); enter(ui); ui.back(); assert.equal(ui.closed(), 0);
  assert.equal(ui.alerts[0][0], 'Leave client details?'); const leave = ui.alerts[0][2][1].onPress;
  f.flags.current = false; leave(); assert.equal(ui.closed(), 0); ui.render(); assert.equal(ui.tree, null); ui.unmount();
  const g = fixture(), v = g.ui; await v.flush(); enter(v); v.button('Back').props.onPress(); v.alerts[0][2][1].onPress(); assert.equal(v.closed(), 1); v.unmount();
});
test('recovered delivery reservation opens existing progress and requires refresh after a stale version', async () => {
  let opened = 0; const f = fixture({onContinue: () => opened++}); f.values.set(key, reference);
  f.rows.set(owner + ':' + reference, {...packageRow(), deliveryReserved: true});
  await f.ui.flush(); await f.model.load(); f.ui.render(); assert.ok(f.ui.button('Open saved package')); assert.match(f.ui.text, /reserved delivery/);
  f.rows.get(owner + ':' + reference).version = 2; await f.ui.button('Open saved package').props.onPress(); f.ui.render();
  assert.equal(opened, 0); assert.equal(f.ui.button('Open saved package').props.disabled, true);
  await f.ui.button('Refresh saved package').props.onPress(); f.ui.render(); assert.equal(f.ui.button('Open saved package').props.disabled, false); f.ui.unmount();
});
test('StrictMode replay remains usable, replaced models hide old private fields and stale callbacks cannot navigate', async () => {
  const f = fixture(), ui = f.ui; ui.replay(); await ui.flush(); enter(ui); const stale = ui.button('Back');
  const g = nativePackageRuntimeFixture(), next = createPackageClientDetails({userId: owner, selection: {transaction: 'seller', documents: ['TREC-55-1']}, session: g.session()});
  ui.render(next); stale.props.onPress(); await ui.flush(); assert.equal(ui.closed(), 0); assert.equal(ui.input('Client 1 legal name').props.value, '');
  assert.equal(f.model.getSnapshot().details, null); ui.unmount(); await new Promise(resolve => setImmediate(resolve)); assert.equal(next.getSnapshot().details, null);
});

test('saved editing requires review and explicit Save changes, then shows actual corrected clients without another create', async () => {
  const f = fixture(), ui = f.ui; await ui.flush(); enter(ui); await ui.button('Review client details').props.onPress(); ui.render();
  await ui.button('Save package draft').props.onPress(); ui.render(); ui.button('Edit saved client details').props.onPress(); ui.render();
  ui.input('Client 1 legal name').props.onChangeText('Corrected QA'); ui.render(); ui.back(); assert.equal(ui.alerts.length, 1);
  ui.alerts[0][2][0].onPress();
  await ui.button('Review client details').props.onPress(); ui.render(); assert.ok(ui.button('Save changes')); assert.equal(ui.button('Save package draft'), undefined);
  await ui.button('Save changes').props.onPress(); ui.render(); assert.match(ui.text, /Corrected QA/);
  assert.equal(f.rows.size, 1); assert.equal(f.model.getSnapshot().package.version, 2); ui.unmount();
});

test('leave confirmation is single-use and obsolete choices cannot discard a newer edit', async () => {
  const f = fixture(), ui = f.ui; await ui.flush(); enter(ui);
  ui.back(); ui.back(); assert.equal(ui.alerts.length, 1);
  const old = ui.alerts[0]; old[2][0].onPress();
  ui.input('Client 1 legal name').props.onChangeText('Retained second edit'); ui.render(); ui.back();
  assert.equal(ui.alerts.length, 2);
  old[2][1].onPress(); assert.equal(ui.closed(), 0);
  // An old cancel cannot unlock controls behind a newer native prompt.
  old[2][0].onPress();
  ui.input('Client 1 legal name').props.onChangeText('Unintended queued edit');
  ui.address().props.onChangeText('Unintended queued address');
  await ui.button('Review client details').props.onPress(); ui.render();
  assert.equal(f.model.getSnapshot().phase, 'editing');
  assert.equal(ui.input('Client 1 legal name').props.value, 'Retained second edit');
  assert.equal(f.model.getSnapshot().details.clientInfo.propertyAddress, '');
  const leave = ui.alerts[1][2][1].onPress; leave(); leave();
  assert.equal(ui.closed(), 1); ui.unmount();
});

test('dismissing a leave prompt retains editable fields and retires its destructive callback', async () => {
  const f = fixture(), ui = f.ui; await ui.flush(); enter(ui); ui.back();
  const old = ui.alerts[0]; assert.equal(typeof old[3]?.onDismiss, 'function'); old[3].onDismiss();
  ui.input('Client 1 legal name').props.onChangeText('Still editing'); ui.render();
  old[2][1].onPress(); assert.equal(ui.closed(), 0);
  assert.equal(ui.input('Client 1 legal name').props.value, 'Still editing'); ui.unmount();
});

test('address lookup can settle behind the prompt without changing the retained address or freezing review', async () => {
  const f = fixture(), ui = f.ui; await ui.flush(); enter(ui);
  ui.address().props.onChangeText('Retained address'); ui.address().props.onSelecting(true); ui.render();
  const address = ui.address(); ui.back();
  address.props.onSelectAddress({formattedAddress: 'Unintended selection'});
  address.props.onSelecting(false); ui.alerts[0][2][0].onPress(); ui.render();
  assert.equal(f.model.getSnapshot().details.clientInfo.propertyAddress, 'Retained address');
  assert.equal(ui.button('Review client details').props.disabled, false); ui.unmount();
});

test('replaced and unmounted details retire pending leave prompts', async () => {
  const f = fixture(), ui = f.ui; await ui.flush(); enter(ui); ui.back(); const old = ui.alerts[0];
  const nextFixture = nativePackageRuntimeFixture();
  const next = createPackageClientDetails({userId: owner, selection: {transaction: 'buyer', documents: ['TXR-1507']}, session: nextFixture.session()});
  ui.render(next); await ui.flush(); old[2][1].onPress(); assert.equal(ui.closed(), 0);
  enter(ui); ui.back(); const pending = ui.alerts[1]; ui.unmount(); pending[2][1].onPress();
  assert.equal(ui.closed(), 0);
});
