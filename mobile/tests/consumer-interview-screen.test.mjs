import test from 'node:test';
import assert from 'node:assert/strict';
import {consumerFormFixture, consumerValues, owner} from './helpers/consumer-form-fixture.mjs';
import {consumerInterviewHost} from './helpers/consumer-interview-host.mjs';
const checkbox = ui => ui.nodes.find(row => row.props.accessibilityRole === 'checkbox');
async function fixture(code = 'TXR-1506', valid = false, overrides = {}) {
  const f = consumerFormFixture(), session = f.session(); await session.loadSources(); await session.recover(code); const model = session.createInterview(code);
  if (valid) for (const [name, value] of Object.entries(consumerValues[code])) model.set(name, value);
  let closed = 0, opened = 0;
  const ui = consumerInterviewHost({model, userId: owner, sourceId: session.getSource().id, sourceRevision: session.getSource().revision,
    addressLookup: session.createAddressLookup(), isCurrent: session.isCurrent, onSave: answers => session.save(answers), onRecover: () => session.recover(code),
    onSaved: () => opened++, onClose: () => closed++, ...overrides});
  return {...f, session, model, ui, closed: () => closed, opened: () => opened};
}
function review(ui) {for (let i = 0; i < 8 && ui.button('Continue'); i++) {ui.button('Continue').props.onPress(); ui.render();} assert.ok(ui.button('Prepare document'));}
test('continuous native typing stays in white stable fields; source-required answers and acknowledgement gate progress', async () => {
  const f = await fixture(), ui = f.ui;
  assert.equal(ui.input('Consumer 1 full name').props.style.color, '#ffffff'); const key = ui.input('Consumer 1 full name').key;
  for (const value of ['Q', 'QA', 'QA José 李']) {ui.input('Consumer 1 full name').props.onChangeText(value); ui.render(); assert.equal(ui.input('Consumer 1 full name').props.value, value); assert.equal(ui.input('Consumer 1 full name').key, key);}
  ui.button('Continue').props.onPress(); ui.render(); assert.match(ui.text, /Complete consumer transaction role/); assert.equal(f.rows.size, 0);
  ui.nodes.find(row => row.props.accessibilityRole === 'radio' && row.props.accessibilityLabel.endsWith(': Buyer')).props.onPress(); ui.render();
  assert.equal(ui.nodes.find(row => row.props.accessibilityRole === 'radio' && row.props.accessibilityState.checked).props.children.props.children, '✓ Buyer');
  ui.button('Continue').props.onPress(); ui.render(); assert.equal(checkbox(ui).props.accessibilityState.checked, false);
  ui.button('Continue').props.onPress(); ui.render(); assert.match(ui.text, /Confirm the acknowledgement/); assert.equal(f.rows.size, 0); ui.unmount();
});
test('both actual SDK-backed interviews require explicit Prepare then offer a saved-return action without clearing the reference', async () => {
  for (const code of ['TXR-1506', 'TXR-1508']) {
    const f = await fixture(code, true), ui = f.ui; review(ui); await ui.button('Prepare document').props.onPress(); ui.render();
    assert.match(ui.text, /Document draft saved/); assert.match(ui.text, /QA José 李/); assert.equal(f.rows.size, 1); assert.equal(f.values.size, 1);
    await ui.button('Return to document package').props.onPress(); assert.equal(f.opened(), 1); assert.equal(f.values.size, 1); ui.unmount();
  }
});
test('unknown save disables editing/repeat Prepare and explicit Check recovers the same native record', async () => {
  const f = await fixture('TXR-1506', true), ui = f.ui; review(ui); f.flags.lost = true;
  await ui.button('Prepare document').props.onPress(); ui.render(); assert.equal(ui.button('Prepare document').props.disabled, true);
  assert.ok(ui.button('Check saved document')); const count = f.requests.filter(row => row.body?.action.startsWith('create_')).length;
  await ui.button('Check saved document').props.onPress(); ui.render(); assert.ok(ui.button('Return to document package'));
  assert.equal(f.rows.size, 1); assert.equal(f.requests.filter(row => row.body?.action.startsWith('create_')).length, count); ui.unmount();
});
test('Google address resolution blocks Continue without disabling/cancelling its own picker; full chosen address is retained', async () => {
  const f = await fixture('TXR-1508', true), ui = f.ui; ui.button('Continue').props.onPress(); ui.render();
  let picker = ui.nodes.find(row => row.type === 'AddressInput'); picker.props.onSelecting(true); ui.render();
  assert.equal(ui.button('Continue').props.disabled, true); assert.equal(ui.nodes.find(row => row.type === 'AddressInput').props.disabled, false);
  picker = ui.nodes.find(row => row.type === 'AddressInput'); picker.props.onSelectAddress({formattedAddress: '2 Complete QA Road, Plano TX 75024', components: []}); ui.render();
  assert.equal(ui.button('Continue').props.disabled, false); assert.equal(f.model.getValues().propertyAddress, '2 Complete QA Road, Plano TX 75024'); ui.unmount();
});
test('Back confirms unsaved data once, retains recovery identity and stale confirmation cannot leave another account', async () => {
  const f = await fixture(), ui = f.ui; ui.input('Consumer 1 full name').props.onChangeText('QA'); ui.render(); ui.back(); ui.back();
  assert.equal(ui.alerts.length, 1); assert.equal(f.closed(), 0); const leave = ui.alerts[0][2][1].onPress;
  f.flags.current = false; leave(); assert.equal(f.closed(), 0); ui.render(); assert.equal(ui.tree, null); ui.unmount();
});
test('double Prepare and stale callbacks cannot create or display a second saved document', async () => {
  let release; const wait = new Promise(resolve => release = resolve);
  const f = await fixture('TXR-1506', true), ui = f.ui; review(ui); const original = ui.props.onSave;
  ui.render({onSave: async answers => {await wait; return original(answers);}});
  const button = ui.button('Prepare document'); const first = button.props.onPress(); await button.props.onPress();
  release(); await first; ui.render(); assert.equal(f.rows.size, 1); assert.equal(f.ids(), 1); ui.unmount();
});

test('an obsolete Leave choice cannot close a newer consumer-document editing decision', async () => {
  const f = await fixture('TXR-1506', true), ui = f.ui;
  ui.back(); const old = ui.alerts[0]; old[2][0].onPress(); ui.back();
  assert.equal(ui.alerts.length, 2); old[2][1].onPress(); assert.equal(f.closed(), 0);
  old[2][0].onPress();
  ui.input('Consumer 1 full name').props.onChangeText('Unintended edit'); ui.render();
  assert.equal(f.model.getValues().consumerOne, consumerValues['TXR-1506'].consumerOne);
  const leave = ui.alerts[1][2][1].onPress; leave(); leave();
  assert.equal(f.closed(), 1); ui.unmount();
});

test('queued Continue cannot move the interview behind its leave confirmation', async () => {
  const f = await fixture('TXR-1506', true), ui = f.ui, next = ui.button('Continue');
  ui.back(); next.props.onPress(); ui.render();
  assert.ok(ui.input('Consumer 1 full name'));
  ui.alerts[0][2][0].onPress(); ui.button('Continue').props.onPress(); ui.render();
  assert.equal(ui.input('Consumer 1 full name'), undefined); ui.unmount();
});

test('leaving a pristine or saved document navigates once and saved recovery remains intact', async () => {
  for (const saved of [false, true]) {
    const f = await fixture('TXR-1506', saved), ui = f.ui;
    if (saved) {review(ui); await ui.button('Prepare document').props.onPress(); ui.render();}
    const leave = ui.button('Back to your workspace').props.onPress;
    leave(); leave(); assert.equal(f.closed(), 1); assert.equal(ui.alerts.length, 0);
    assert.equal(f.rows.size, saved ? 1 : 0); assert.equal(f.values.size, saved ? 1 : 0); ui.unmount();
  }
});
