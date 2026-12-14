import test from 'node:test';
import assert from 'node:assert/strict';
import {packagePreparationFixture, sourceId} from './helpers/native-package-preparation-fixture.mjs';
const checkbox = ui => ui.nodes.find(row => row.props.accessibilityRole === 'checkbox');
test('actual native screen lists selected names and a saved packet’s actual contents before compatibility review', async () => {
  const f = await packagePreparationFixture(), ui = f.host({onContinue: async () => {}}); await ui.flush();
  assert.match(ui.text, /General Information/); assert.match(ui.text, /Includes: TXR-1507, TXR-1506/);
  assert.equal(ui.button('Check selected forms').props.disabled, true); checkbox(ui).props.onPress(); ui.render();
  await ui.button('Check selected forms').props.onPress(); ui.render();
  assert.match(ui.text, /Review prepared forms/); assert.match(ui.text, /Nothing was sent/); assert.equal(checkbox(ui).props.disabled, true);
  assert.ok(ui.button('Continue to document review')); ui.button('Change saved-form choices').props.onPress(); ui.render();
  assert.equal(ui.button('Continue to document review'), undefined); ui.unmount();
});
test('missing saved forms and source errors do not expose a false Continue or send action', async () => {
  const f = await packagePreparationFixture(); f.candidates.length = 0; const ui = f.host(); await ui.flush();
  assert.match(ui.text, /No matching prepared forms/); assert.equal(ui.button('Check selected forms').props.disabled, true);
  f.flags.preparationFail = true; await ui.button('Refresh saved forms').props.onPress(); ui.render();
  assert.equal(ui.button('Check selected forms'), undefined); assert.match(ui.text, /could not be confirmed/);
  assert.ok(ui.nodes.some(n => n.props.accessibilityLiveRegion === 'polite')); assert.doesNotMatch(ui.text, /PRIVATE/); ui.unmount();
});
test('other-request forms are disabled with a reason; current-package reservations stay available', async () => {
  const f = await packagePreparationFixture(); f.candidates[0].signingAvailability = 'other_request'; const ui = f.host(); await ui.flush();
  assert.equal(checkbox(ui).props.disabled, true); assert.match(ui.text, /another signature request/);
  f.candidates[0].signingAvailability = 'this_package'; await ui.button('Refresh saved forms').props.onPress(); ui.render();
  assert.equal(checkbox(ui).props.disabled, false); assert.match(ui.text, /Saved for this package/); ui.unmount();
});
test('form opening and review handoff are explicit and return only the current saved package/selection', async () => {
  const f = await packagePreparationFixture(); let opened, reviewed;
  const ui = f.host({onPrepare: value => opened = value, onContinue: value => reviewed = value}); await ui.flush();
  await ui.button('Prepare TXR-1507').props.onPress(); ui.render(); assert.equal(opened.documentCode, 'TXR-1507'); assert.equal(opened.package.id, f.saved.id);
  checkbox(ui).props.onPress(); ui.render(); await ui.button('Check selected forms').props.onPress(); ui.render();
  await ui.button('Continue to document review').props.onPress(); ui.render(); assert.deepEqual(reviewed.selection.agreementIds, [sourceId]);
  assert.equal(reviewed.selection.sent, false); assert.equal(ui.button('Continue to document review').props.disabled, true); ui.unmount();
});
test('StrictMode replay and account change keep the screen alive only for its current owner', async () => {
  const f = await packagePreparationFixture(), ui = f.host(); ui.replay(); await ui.flush(); assert.ok(checkbox(ui));
  const stale = checkbox(ui), back = ui.button('Back'); f.flags.current = false; stale.props.onPress(); back.props.onPress(); ui.render();
  assert.equal(ui.tree, null); assert.equal(ui.closed(), 0); assert.equal(f.model.getSnapshot().package, null); ui.unmount();
});
