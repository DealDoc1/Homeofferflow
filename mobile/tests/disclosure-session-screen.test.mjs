import test from 'node:test';
import assert from 'node:assert/strict';
import {disclosureRuntimeFixture, owner, id} from './helpers/disclosure-runtime-fixture.mjs';
import {createDisclosureInterviewScreen} from '../src/disclosure/disclosure-interview-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
async function fixture() {
  const f = disclosureRuntimeFixture(), {s, model} = await f.open(); let returned;
  const source = s.getSource();
  const ui = listingInterviewHost({model, userId: owner, sourceId: source.id, sourceRevision: source.revision,
    addressLookup: s.createAddressLookup(), isCurrent: s.isCurrent, onSave: answers => s.save(answers), onRecover: () => s.recover(),
    onSaved: result => {returned = result;}, savedActionLabel: 'Open saved disclosure', onClose() {}}, {factory: createDisclosureInterviewScreen});
  const review = () => {for (let i = 0; i < 40 && ui.button('Continue'); i++) {ui.button('Continue').props.onPress(); ui.render();} assert.ok(ui.button('Save disclosure draft'));};
  const close = () => {ui.unmount(); s.dispose();};
  return {...f, s, model, ui, review, close, returned: () => returned};
}

test('actual interview reaches model/runtime/SDK save and returns owned disclosure without clearing recovery reference', async () => {
  const f = await fixture(); f.model.set('seller.notes', 'QA Seller supplied facts — 李'); f.review();
  await f.ui.button('Save disclosure draft').props.onPress(); f.ui.render(); assert.match(f.ui.text, /Disclosure draft saved/);
  assert.equal(f.creates(), 1); assert.equal(f.records.get(id).intake.responseData.notes, 'QA Seller supplied facts — 李');
  await f.ui.button('Open saved disclosure').props.onPress(); assert.equal(f.returned().draft.id, id); assert.equal(f.values.size, 1);
  assert.equal(f.calls.some(body => /send|sign|attest/.test(body?.action || '')), false); f.close();
});
test('lost SDK response locks repeat Save then explicit Check recovers same owned disclosure with no extra insert', async () => {
  const f = await fixture(); f.review(); f.flags.lost = true;
  await f.ui.button('Save disclosure draft').props.onPress(); f.ui.render(); assert.equal(f.ui.button('Save disclosure draft').props.disabled, true);
  await f.ui.button('Check saved document').props.onPress(); f.ui.render(); assert.match(f.ui.text, /Disclosure draft saved/);
  assert.equal(f.creates(), 1); assert.equal(f.ids(), 1); assert.equal(f.records.size, 1); f.close();
});
test('recovered signed and read-only disclosures use accurate status without inventing a signing request', async () => {
  for (const status of ['draft', 'signed']) {
    const f = await fixture(); f.review(); f.flags.lost = true;
    await f.ui.button('Save disclosure draft').props.onPress(); f.ui.render();
    const row = f.records.get(id); row.status = status; row.editable = false;
    await f.ui.button('Check saved document').props.onPress(); f.ui.render();
    assert.match(f.ui.text, status === 'signed' ? /already signed/ : /read-only/);
    assert.doesNotMatch(f.ui.text, /has an existing signing request/); assert.equal(f.creates(), 1); f.close();
  }
});
test('read recovery failure retains original answers and cannot create or unlock a replacement save', async () => {
  const f = await fixture(); f.review(); f.flags.lost = true;
  await f.ui.button('Save disclosure draft').props.onPress(); f.ui.render();
  f.flags.authOwner = '44444444-4444-4444-8444-444444444444';
  await f.ui.button('Check saved document').props.onPress(); f.ui.render();
  assert.match(f.ui.text, /could not be checked/); assert.equal(f.ui.button('Save disclosure draft').props.disabled, true);
  assert.equal(f.creates(), 1); assert.equal(f.model.collect().sellerNames[0], 'QA José 李'); f.close();
});
test('double save and a stale account callback cannot display or return a second disclosure', async () => {
  const f = await fixture(); f.review(); let release; const wait = new Promise(resolve => release = resolve);
  const original = f.ui.props.onSave; f.ui.render({onSave: async answers => {await wait; return original(answers);}});
  const button = f.ui.button('Save disclosure draft'); const work = button.props.onPress(); await button.props.onPress(); release(); await work; f.ui.render();
  assert.equal(f.creates(), 1); const open = f.ui.button('Open saved disclosure'); f.flags.current = false; await open.props.onPress(); assert.equal(f.returned(), undefined);
  f.ui.render(); assert.equal(f.ui.tree, null); f.close();
});
