import test from 'node:test';
import assert from 'node:assert/strict';
import {packageLibraryFixture} from './helpers/document-package-library-fixture.mjs';
import {packageLibraryHost} from './helpers/document-package-library-host.mjs';

test('actual library screen explains incompatible notices while keeping the matching party notice selectable',async()=>{
 const f=packageLibraryFixture(),ui=packageLibraryHost(f.model);await ui.flush();
 assert.equal(ui.checkbox('TREC-62-0').props.disabled,true);
 assert.equal(ui.checkbox('TREC-62-0').props.accessibilityHint,'Prepare this notice in a Seller package.');
 assert.equal(ui.checkbox('TREC-38-8').props.disabled,false);
 f.model.setTransaction('seller');ui.render();
 assert.equal(ui.checkbox('TREC-38-8').props.disabled,true);
 assert.equal(ui.checkbox('TREC-38-8').props.accessibilityHint,'Prepare this notice in a Buyer package.');
 assert.equal(ui.checkbox('TREC-62-0').props.disabled,false);
 assert.match(ui.text,/Prepare this notice in a Buyer package/);
 ui.unmount();
});
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';

test('actual screen exposes the complete checkbox library, transaction radio states and white local search', async () => {
  const f = packageLibraryFixture(), ui = packageLibraryHost(f.model); await ui.flush();
  assert.equal(ui.nodes.filter(row => row.props.accessibilityRole === 'checkbox').length, f.model.getSnapshot().catalog.documents.length);
  assert.equal(ui.button('Buyer').props.accessibilityState.checked, true);
  assert.equal(ui.checkbox('TXR-1507').props.disabled, false); assert.equal(ui.checkbox('TREC-55-1').props.disabled, true);
  assert.equal(ui.button('Review selection (0)').props.disabled, true);
  assert.equal(ui.input().props.style.color, colors.ink); assert.equal(colors.ink, '#ffffff');
  for (const value of ['1', '15', '1507']) {ui.input().props.onChangeText(value); ui.render(); assert.equal(ui.input().props.value, value);}
  assert.equal(ui.input().key, null); assert.equal(ui.checkbox('TXR-1507').props.disabled, false);
  assert.equal(f.requests.length, 1); ui.unmount();
});

test('checkbox interaction and server review preserve names and never imply preparation or signing', async () => {
  const f = packageLibraryFixture(); let next = 0; const ui = packageLibraryHost(f.model, {onContinue: async () => next++}); await ui.flush();
  ui.checkbox('TXR-1507').props.onPress(); ui.checkbox('TXR-1506').props.onPress(); ui.checkbox('IABS').props.onPress(); ui.render();
  await ui.button('Review selection (3)').props.onPress(); ui.render();
  assert.match(ui.text, /Review document selection/); assert.match(ui.text, /No document has been saved, prepared or sent/);
  assert.match(ui.text, /General Information/); assert.equal(next, 0);
  await ui.button('Continue to client details').props.onPress(); ui.render();
  assert.equal(next, 1); assert.equal(ui.button('Continue to client details').props.disabled, true);
  assert.equal(f.requests.some(row => /save|send|prepare|create/.test(row.action)), false); ui.unmount();
});

test('selection changes and transaction changes are accessible, explicit and clear old validation', async () => {
  const f = packageLibraryFixture(), ui = packageLibraryHost(f.model); await ui.flush();
  ui.checkbox('TXR-1507').props.onPress(); ui.render(); await ui.button('Review selection (1)').props.onPress(); ui.render();
  assert.equal(ui.button('Continue to client details'), undefined);
  ui.button('Change selection').props.onPress(); ui.render(); ui.button('Seller').props.onPress(); ui.render();
  assert.equal(ui.button('Seller').props.accessibilityState.checked, true); assert.equal(ui.checkbox('TREC-55-1').props.disabled, false);
  assert.equal(ui.button('Review selection (0)').props.disabled, true); assert.equal(f.model.getSnapshot().selection, null); ui.unmount();
});

test('unavailable IABS and empty searches explain the condition without a browser or write action', async () => {
  const f = packageLibraryFixture(); f.flags.iabs = 'needs_setup'; const ui = packageLibraryHost(f.model); await ui.flush();
  assert.equal(ui.checkbox('IABS').props.disabled, true); assert.match(ui.text, /Add your IABS in Profile first/);
  ui.input().props.onChangeText('No such fictional form'); ui.render(); assert.match(ui.text, /No matching documents/);
  assert.equal(ui.button('Review selection (0)').props.disabled, true); ui.unmount();
});

test('refresh failure retains the visible selection and safe error; missing selections can be removed', async () => {
  const f = packageLibraryFixture(), ui = packageLibraryHost(f.model); await ui.flush(); ui.checkbox('TXR-1507').props.onPress(); ui.render();
  f.flags.failLoad = true; await ui.button('Refresh library').props.onPress(); ui.render();
  assert.match(ui.text, /Your selection is unchanged/); assert.doesNotMatch(ui.text, /PRIVATE/); assert.equal(ui.checkbox('TXR-1507').props.accessibilityState.checked, true);
  f.flags.failLoad = false; f.flags.removed = ['TXR-1507']; await ui.button('Refresh library').props.onPress(); ui.render();
  assert.match(ui.text, /Document no longer in the library/); ui.button('Remove TXR-1507').props.onPress(); ui.render();
  assert.equal(ui.button('Review selection (0)').props.disabled, true); ui.unmount();
});

test('server rejection is announced without granting a validated Continue action', async () => {
  const f = packageLibraryFixture(), ui = packageLibraryHost(f.model, {onContinue: async () => assert.fail('invalid selection')}); await ui.flush();
  ui.checkbox('TXR-1507').props.onPress(); ui.checkbox('TXR-1501').props.onPress(); ui.render(); await ui.button('Review selection (2)').props.onPress(); ui.render();
  assert.match(ui.text, /Choose either the short or long/); assert.equal(ui.button('Continue to client details'), undefined);
  assert.ok(ui.nodes.some(node => node.props.accessibilityLiveRegion === 'polite' && String(node.props.children).includes('Choose either'))); ui.unmount();
});

test('stale callbacks/account changes and unmount cannot navigate or return private snapshots', async () => {
  const f = packageLibraryFixture(), ui = packageLibraryHost(f.model); await ui.flush(); const checkbox = ui.checkbox('TXR-1507'), back = ui.button('Back');
  f.flags.current = false; checkbox.props.onPress(); back.props.onPress(); ui.render();
  assert.equal(ui.tree, null); assert.equal(ui.closed(), 0); assert.equal(f.model.getSnapshot().catalog, null);
  ui.unmount(); await new Promise(resolve => setImmediate(resolve)); assert.equal(f.model.isCurrent(), false);
});

test('Strict Mode effect replay preserves a current model, and hardware Back uses the same safe handler', async () => {
  const f = packageLibraryFixture(), ui = packageLibraryHost(f.model); ui.replay(); await ui.flush();
  assert.equal(f.model.isCurrent(), true); assert.equal(ui.back(), true); assert.equal(ui.closed(), 1);
  assert.equal(f.requests.length, 1); ui.unmount();
});

test('multiword and compact-number search preserve selected documents, input identity and local-only lookup', async () => {
  const f=packageLibraryFixture(),ui=packageLibraryHost(f.model);await ui.flush();
  ui.checkbox('TXR-1507').props.onPress();ui.render();
  const initial=ui.input();
  for(const value of ['b','buyer','buyer short','TXR1507','']) {
    ui.input().props.onChangeText(value);ui.render();
    assert.equal(ui.input().type,initial.type);assert.equal(ui.input().key,initial.key);
    assert.equal(ui.input().props.value,value);
    assert.equal(ui.checkbox('TXR-1507').props.accessibilityState.checked,true);
    assert.deepEqual(f.model.getSnapshot().selectedCodes,['TXR-1507']);
  }
  ui.input().props.onChangeText('buyer short');ui.render();
  assert.equal(ui.nodes.filter(row=>row.props.accessibilityRole==='checkbox').length,1);
  assert.equal(ui.input().props.style.color,'#ffffff');assert.equal(f.requests.length,1);
  f.flags.current=false;initial.props.onChangeText('seller');ui.render();assert.equal(ui.tree,null);
  ui.unmount();
});
