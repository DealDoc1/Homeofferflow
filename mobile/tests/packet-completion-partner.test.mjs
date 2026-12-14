import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deliveryFixture} from './helpers/representation-delivery-fixture.mjs';
import {nativeListingDeliveryFixture} from './helpers/native-listing-delivery-fixture.mjs';
import {representationDeliveryHost as render} from './helpers/representation-delivery-host.mjs';
import {createListingDeliveryScreen} from '../src/listing/listing-delivery-screen.mjs';
const panel=ui=>ui.nodes.find(n=>n.type==='CompletionPartnerPanel');
const bindings={CompletionPartnerPanel:'CompletionPartnerPanel'};
test('both listing types show only the injected public partner component on review and confirmed sent/completed states',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){
  const f=await nativeListingDeliveryFixture(code),ui=render(f.review,{factory:createListingDeliveryScreen,bindings});await ui.flush();assert.equal(panel(ui),undefined);assert.equal(ui.button('Prepare packet for review').props.disabled,false);
  await f.ready();ui.render();const props=panel(ui).props;assert.deepEqual(Object.keys(props).sort(),['contextKey','disabled','isCurrent']);assert.equal(props.contextKey,f.row.id);assert.equal(props.disabled,false);assert.equal(props.isCurrent(),true);assert.equal(f.requests.some(r=>r.body?.action==='send_native_listing_for_signature'),false);
  await f.review.send();ui.render();assert.equal(f.review.getSnapshot().phase,'sent');assert.ok(panel(ui));assert.ok(ui.button('Check signing status'));assert.ok(ui.nodes.indexOf(ui.button('Check signing status'))<ui.nodes.indexOf(panel(ui)));
  f.flags.status='Buyer Signatures Complete';await f.review.checkStatus();ui.render();assert.equal(f.review.getSnapshot().phase,'completed');assert.ok(panel(ui));assert.ok(ui.button('Print signed packet'));assert.equal(ui.button('Send to all signers'),undefined);
  f.setCurrent(false);assert.equal(props.isCurrent(),false);ui.render();assert.equal(ui.nodes.length,0);
 }
});
test('representation review shares the optional component without blocking its native signing controls',async()=>{
 const f=deliveryFixture(),ui=render(f.model,{bindings});await ui.flush();assert.equal(panel(ui),undefined);await f.ready();ui.render();assert.ok(panel(ui));assert.ok(ui.button('Open signing PDF'));assert.equal(f.events.some(e=>e[0]==='send'),false);
 let finish;f.services.preview=async()=>new Promise(resolve=>finish=resolve);const work=f.model.open();ui.render();assert.equal(panel(ui).props.disabled,true);await new Promise(resolve=>setImmediate(resolve));finish({opened:true});await work;ui.render();assert.equal(panel(ui).props.disabled,false);
 const plain=render(deliveryFixture().model);await plain.flush();assert.equal(panel(plain),undefined);
});
test('uncertain signing never displays a completion partner panel or claims confirmation',async()=>{
 const f=deliveryFixture({send:async()=>{throw Error('Fictional lost send');}}),ui=render(f.model,{bindings});await ui.flush();await f.ready();await f.model.send();ui.render();assert.equal(f.model.getSnapshot().phase,'uncertain');assert.equal(panel(ui),undefined);assert.ok(ui.button('Check signing status'));
});
test('both concrete bindings receive the same existing root public partner panel',()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
 for(const name of ['Representation','Listing']){
  assert.match(app,new RegExp('createNative'+name+'Bindings\\(\\{[^;]*CompletionPartnerPanel'));
  const source=readFileSync(new URL('../src/'+name.toLowerCase()+'/native-'+name.toLowerCase()+'-bindings.mjs',import.meta.url),'utf8');assert.match(source,/create(?:Representation|Listing)DeliveryScreen\(\{[^;]*CompletionPartnerPanel/);
 }
});
