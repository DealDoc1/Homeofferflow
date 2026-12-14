import test from 'node:test';
import assert from 'node:assert/strict';
import {deliveryFixture,tick} from './helpers/representation-delivery-fixture.mjs';
import {representationDeliveryHost as render} from './helpers/representation-delivery-host.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
test('native email entry keeps the full typed value and explicit white text on the website navy palette',async()=>{
 const f=deliveryFixture(),ui=render(f.model);await ui.flush();const label=`Client 1 email — ${f.source.clientNames[0]}`;let typed='';for(const c of 'client@example.test'){typed+=c;ui.input(label).props.onChangeText(typed);ui.render();assert.equal(ui.input(label).props.value,typed);}assert.equal(ui.input(label).props.style.color,colors.ink);assert.equal(colors.ink,'#ffffff');assert.equal(ui.input(label).props.autoCapitalize,'none');assert.equal(ui.button('Send to all signers'),undefined);assert.equal(f.events.some(e=>e[0]==='send'),false);
});
test('review shows exact packet and recipients, printing does not unlock Send, and one visible confirmation submits once',async()=>{
 const f=deliveryFixture(),ui=render(f.model);await ui.flush();ui.input(`Client 1 email — ${f.source.clientNames[0]}`).props.onChangeText('client@example.test');await ui.button('Prepare packet for review').props.onPress();ui.render();assert.match(ui.text,/Signing recipients/);assert.match(ui.text,/client@example.test/);assert.equal(ui.button('Send to all signers').props.disabled,true);await ui.button('Print unsigned packet').props.onPress();ui.render();assert.equal(ui.checkbox().props.disabled,true);await ui.button('Open signing PDF').props.onPress();ui.render();assert.equal(ui.checkbox().props.disabled,false);ui.checkbox().props.onPress();ui.render();assert.equal(ui.button('Send to all signers').props.disabled,false);await ui.button('Send to all signers').props.onPress();ui.render();assert.match(ui.text,/Sent for signature/);assert.match(ui.text,/Test mode/);assert.equal(ui.button('Send to all signers'),undefined);assert.equal(f.events.filter(e=>e[0]==='send').length,1);
});
test('unconfirmed sends display Check instead of Retry or another Send',async()=>{
 const f=deliveryFixture({send:async()=>{throw Error('PRIVATE timeout');}});await f.ready();const ui=render(f.model);await ui.flush(); // Mount reload intentionally invalidates any prior private preview.
 f.model.setClientEmail(0,'client@example.test');await f.model.prepare();await f.model.open();f.model.setConfirmed(true);ui.render();await ui.button('Send to all signers').props.onPress();ui.render();assert.match(ui.text,/could not be confirmed/);assert.doesNotMatch(ui.text,/PRIVATE/);assert.ok(ui.button('Check signing status'));assert.equal(ui.button('Send to all signers'),undefined);
});
test('completed packets expose native open, print and share without another send action',async()=>{
 const f=deliveryFixture();Object.assign(f.source,{status:'signed',signingStatus:'completed',documentId:'provider-id'});const ui=render(f.model);await ui.flush();for(const label of ['Open signed packet','Print signed packet','Share signed packet'])await ui.button(label).props.onPress();assert.equal(f.events.filter(e=>e[0]==='send').length,0);assert.equal(ui.button('Send to all signers'),undefined);
});
test('stale account callbacks cannot edit or send; effect replay keeps the active review alive and final unmount clears it',async()=>{
 const f=deliveryFixture(),ui=render(f.model);ui.replay();await ui.flush();const input=ui.input(`Client 1 email — ${f.source.clientNames[0]}`);f.setCurrent(false);input.props.onChangeText('PRIVATE');ui.render();assert.equal(ui.nodes.length,0);assert.equal(await f.model.send(),false);ui.unmount();await tick();assert.equal(f.model.getSnapshot().agreement,null);
});
