import test from 'node:test';
import assert from 'node:assert/strict';
import {createDisclosureInterviewModel} from '../src/disclosure/disclosure-interview-model.mjs';
import {createDisclosureInterviewScreen} from '../src/disclosure/disclosure-interview-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
import {owner, sourceId, requestId} from './helpers/representation-fixtures.mjs';
const draftId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
function fixture(valid = true) {
  const model = createDisclosureInterviewModel({userId: owner, waterAvailable: true});
  if (valid) {model.set('propertyAddress', '2 Fictional QA Road'); model.set('sellerOne', 'QA José 李');}
  const flags = {current: true, lost: false}; let creates = 0, checks = 0, closed = 0; let saved;
  const ui = listingInterviewHost({model, userId: owner, sourceId, sourceRevision: 'qa-main', isCurrent: () => flags.current,
    onSave: async answers => {
      creates++; saved = {requestId, agreement: {id: draftId, userId: owner, formCode: 'TREC-55-1', sourceId, sourceRevision: 'qa-main', clientNames: answers.sellerNames}};
      if (flags.lost) throw Error('PRIVATE'); return saved;
    }, onRecover: async () => {checks++; return saved ? {...saved, kind: 'saved_agreement'} : {kind: 'not_found'};},
    onClose: () => closed++}, {factory: createDisclosureInterviewScreen});
  return {ui, model, flags, creates: () => creates, checks: () => checks, closed: () => closed};
}
function review(ui) {for (let i = 0; i < 30 && ui.button('Continue'); i++) {ui.button('Continue').props.onPress(); ui.render();} assert.ok(ui.button('Save disclosure draft'));}
const radio = (ui, label, choice) => ui.nodes.find(node => node.props.accessibilityRole === 'radio' && node.props.accessibilityLabel === `${label}: ${choice}`);

test('native disclosure typing stays white and stable; property and seller names gate progress', () => {
  const f = fixture(false), ui = f.ui; const key = ui.input('Seller 1 full name').key;
  for (const value of ['Q', 'QA', 'QA José 李']) {ui.input('Seller 1 full name').props.onChangeText(value); ui.render(); assert.equal(ui.input('Seller 1 full name').props.value, value); assert.equal(ui.input('Seller 1 full name').key, key); assert.equal(ui.input('Seller 1 full name').props.style.color, '#ffffff');}
  ui.button('Continue').props.onPress(); ui.render(); assert.match(ui.text, /Complete property address/); assert.equal(f.creates(), 0); ui.unmount();
});
test('all interview sections reach concise answered-only review and explicit draft save without sending', async () => {
  const f = fixture(), ui = f.ui; f.model.set('seller.range', 'Y'); f.model.set('seller.notes', 'Seller supplied QA facts.');
  review(ui); assert.match(ui.text, /Range: Yes/); assert.match(ui.text, /Seller supplied QA facts/); assert.doesNotMatch(ui.text, /Dishwasher: Not provided/);
  await ui.button('Save disclosure draft').props.onPress(); ui.render(); assert.equal(f.creates(), 1);
  assert.match(ui.text, /seller must review their own answers/); assert.match(ui.text, /No review invitation or signature request was sent/); assert.match(ui.text, /QA José 李/);
  ui.unmount();
});
test('conditional explanation appears and remains while relevant answer changes until explicitly cleared', () => {
  const f = fixture(), ui = f.ui; ui.button('Continue').props.onPress(); ui.render();
  assert.equal(ui.input('If unoccupied, how long since the seller occupied the property?'), undefined);
  radio(ui, 'Is the seller currently occupying the property?', 'No (N)').props.onPress(); ui.render();
  ui.input('If unoccupied, how long since the seller occupied the property?').props.onChangeText('Six months'); ui.render();
  radio(ui, 'Is the seller currently occupying the property?', 'Yes (Y)').props.onPress(); ui.render();
  assert.equal(ui.input('If unoccupied, how long since the seller occupied the property?').props.value, 'Six months'); assert.match(ui.text, /Saved details are kept/);
  ui.input('If unoccupied, how long since the seller occupied the property?').props.onChangeText(''); ui.render();
  assert.equal(ui.input('If unoccupied, how long since the seller occupied the property?'), undefined); ui.unmount();
});
test('optional answers can return to blank without changing blank to No', () => {
  const f = fixture(), ui = f.ui; ui.button('Continue').props.onPress(); ui.render();
  radio(ui, 'Is the seller currently occupying the property?', 'Yes (Y)').props.onPress(); ui.render();
  const blank = ui.nodes.find(node => node.props.accessibilityRole === 'radio' && node.props.accessibilityLabel === 'Is the seller currently occupying the property?: Leave blank');
  assert.ok(blank); assert.equal(blank.props.style.flexBasis, '45%'); assert.ok(blank.props.style.minHeight >= 48); blank.props.onPress(); ui.render(); assert.equal(f.model.getValues()['seller.seller_occupancy'], ''); ui.unmount();
});
test('lost save locks another save and explicit recovery opens the same result without creating again', async () => {
  const f = fixture(), ui = f.ui; review(ui); f.flags.lost = true;
  await ui.button('Save disclosure draft').props.onPress(); ui.render(); assert.ok(ui.button('Check saved document')); assert.equal(ui.button('Save disclosure draft').props.disabled, true);
  await ui.button('Check saved document').props.onPress(); ui.render(); assert.equal(f.creates(), 1); assert.equal(f.checks(), 1); assert.match(ui.text, /Disclosure draft saved/); assert.doesNotMatch(ui.text, /PRIVATE/); ui.unmount();
});
test('Google lookup blocks advancement while selecting and retains its complete selected address', () => {
  const f = fixture(), ui = f.ui; let picker = ui.nodes.find(node => node.type === 'AddressInput'); picker.props.onSelecting(true); ui.render();
  assert.equal(ui.button('Continue').props.disabled, true); picker = ui.nodes.find(node => node.type === 'AddressInput'); assert.equal(picker.props.disabled, false);
  picker.props.onSelectAddress({formattedAddress: '2 Full Fictional QA Road, Plano TX 75024', components: []}); ui.render();
  assert.equal(ui.button('Continue').props.disabled, false); assert.equal(f.model.getValues().propertyAddress, '2 Full Fictional QA Road, Plano TX 75024'); ui.unmount();
});
test('Back confirms unsaved answers once; account changes suppress callbacks and screen content', () => {
  const f = fixture(false), ui = f.ui; ui.input('Seller 1 full name').props.onChangeText('QA'); ui.render(); ui.back(); ui.back(); assert.equal(ui.alerts.length, 1);
  const leave = ui.alerts[0][2][1].onPress; f.flags.current = false; leave(); assert.equal(f.closed(), 0); ui.render(); assert.equal(ui.tree, null); ui.unmount();
});
test('safe source and validation failures preserve entries for correction without locking recovery', async () => {
  const f = fixture(), ui = f.ui; review(ui);
  ui.render({onSave: async () => {throw Object.assign(Error('Refresh the disclosure source.'), {customerSafe: true, code: 'disclosure_source_changed'});}});
  await ui.button('Save disclosure draft').props.onPress(); ui.render(); assert.match(ui.text, /Refresh the disclosure source/);
  assert.equal(ui.button('Save disclosure draft').props.disabled, false); assert.equal(ui.button('Check saved document'), undefined); assert.equal(f.model.collect().sellerNames[0], 'QA José 李'); ui.unmount();
});
