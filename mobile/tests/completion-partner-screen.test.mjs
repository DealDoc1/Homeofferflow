import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {createCompletionPartnerPanel} from '../src/partners/completion-partner-screen.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
const partner={id:'qa',name:'QA Company',category:'Title / closing',market:'North Texas',placement:'Premier Partner',description:'Approved public text',contact:'QA Representative',website:'https://example.test/',websiteLabel:'Visit website',phone:'tel:+12145550123',headshot:'https://example.test/photo',logo:'https://example.test/logo'};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function render({loadPartner=async()=>partner,openContact=async()=>{},...props}={}){
 const slots=[],effects=new Map(),updates=[],nodes=[];let cursor=0,pending=[];
 const api={...React,useRef:value=>{const i=cursor++;return slots[i]||(slots[i]={current:value});},useState:value=>{const i=cursor++;if(!(i in slots))slots[i]=value;return [slots[i],next=>{updates.push(next);slots[i]=typeof next==='function'?next(slots[i]):next;}];},useEffect:(fn,deps)=>{const i=cursor++,old=effects.get(i);if(!old||deps.some((v,j)=>v!==old.deps[j]))pending.push(()=>{old?.cleanup?.();effects.set(i,{deps,fn,cleanup:fn()});});}};
 const Component=createCompletionPartnerPanel({React:api,colors,loadPartner,openContact,...Object.fromEntries(['View','Text','Pressable','Image'].map(key=>[key,key]))});
 const walk=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(walk);nodes.push(e);walk(e.props.children);};
 const ui={props:{contextKey:'offer-1',...props},nodes,updates,render(next){if(next)ui.props={...ui.props,...next};cursor=0;nodes.length=0;walk(Component(ui.props));ui.text=nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).join(' ');const jobs=pending;pending=[];jobs.forEach(fn=>fn());return ui;},button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),unmount(){for(const e of effects.values())e.cleanup?.();},replay(){for(const e of effects.values()){e.cleanup?.();e.cleanup=e.fn();}}};
 return ui.render();
}
test('completion loads its public card once, explains independent choice and labels contact handoffs',async()=>{
 const calls=[];let reads=0;const ui=render({loadPartner:async()=>{reads++;return partner;},openContact:async(...args)=>calls.push(args)});await tick();ui.render();
 assert.equal(reads,1);assert.match(ui.text,/QA Company/);assert.match(ui.text,/Sponsored · Premier Partner/);assert.match(ui.text,/choose any qualified provider independently/);assert.doesNotMatch(ui.text,/beta partner|core partner/i);assert.equal(calls.length,0);
 assert.match(ui.button('Visit website').props.accessibilityHint,/browser/);assert.match(ui.button('Call QA Representative').props.accessibilityHint,/No call is placed automatically/);
 await ui.button('Call QA Representative').props.onPress();assert.deepEqual(calls,[[partner,'phone']]);
 assert.equal(ui.nodes.find(n=>n.type==='Text'&&n.props.children===partner.description).props.style.color,colors.ink);
});
test('pending public lookup is coalesced across rapid taps and React effect replay',async()=>{
 let resolve,reads=0;const gate=new Promise(r=>resolve=r),ui=render({loadPartner:()=>{reads++;return gate;}});
 const staleButton=ui.button('View Premier partner');staleButton.props.onPress();ui.replay();assert.equal(reads,1);ui.render();assert.match(ui.text,/Loading partner information/);resolve(partner);await tick();ui.render();assert.match(ui.text,/QA Company/);
});
test('empty/failed partner lookups keep provider choice optional and allow explicit sanitized retry',async()=>{
 const empty=render({loadPartner:async()=>null});await tick();empty.render();assert.match(empty.text,/No Premier partner/);assert.equal(empty.button('Visit website'),undefined);
 let reads=0;const failed=render({loadPartner:async()=>{reads++;if(reads===1)throw Error('SECRET');return partner;}});await tick();failed.render();assert.match(failed.text,/Try again/);assert.doesNotMatch(failed.text,/SECRET/);await failed.button('Retry partner information').props.onPress();failed.render();assert.match(failed.text,/QA Company/);
});
test('changing or closing the offer discards late partner lookup results',async()=>{
 for(const change of [false,true]){let resolve;const gate=new Promise(r=>resolve=r),ui=render({loadPartner:()=>gate});if(change)ui.render({contextKey:'offer-2',disabled:true});else ui.unmount();const before=ui.updates.length;resolve(partner);await tick();assert.equal(ui.updates.length,before);if(change){ui.render();assert.doesNotMatch(ui.text,/QA Company/);}}
});
test('parent actions disable lookup and stale contact callbacks, with single-flight contact opening',async()=>{
 let reads=0,calls=0,resolve;const gate=new Promise(r=>resolve=r),ui=render({disabled:true,loadPartner:async()=>{reads++;return partner;},openContact:()=>{calls++;return gate;}});assert.equal(reads,0);ui.render({disabled:false});await tick();ui.render();const contact=ui.button('Visit website');ui.render({disabled:true});await contact.props.onPress();assert.equal(calls,0);ui.render({disabled:false});const first=ui.button('Visit website').props.onPress(),second=ui.button('Call QA Representative').props.onPress();assert.equal(calls,1);resolve();await Promise.all([first,second]);
});
test('broken public graphics disappear without losing the public contact card',async()=>{
 const ui=render();await tick();ui.render();const image=ui.nodes.find(n=>n.type==='Image'&&n.props.source.uri===partner.headshot);image.props.onError();ui.render();assert.equal(ui.nodes.filter(n=>n.type==='Image').length,1);assert.match(ui.text,/QA Company/);assert.ok(ui.button('Visit website'));
});
test('contact failures are actionable and never show native service diagnostics',async()=>{
 const ui=render({openContact:async()=>{throw Error('PRIVATE_URL');}});await tick();ui.render();await ui.button('Visit website').props.onPress();ui.render();assert.match(ui.text,/contact action could not be opened/);assert.doesNotMatch(ui.text,/PRIVATE_URL/);
});

test('packet account lifetime invalidation suppresses pending results and stale contact taps immediately',async()=>{
 let current=true,resolve,reads=0;const pending=new Promise(r=>resolve=r),ui=render({isCurrent:()=>current,loadPartner:()=>{reads++;return pending;}});assert.equal(reads,1);current=false;const before=ui.updates.length;resolve(partner);await tick();assert.equal(ui.updates.length,before);
 let active=true,contacts=0;const ready=render({isCurrent:()=>active,openContact:async()=>contacts++});await tick();ready.render();const contact=ready.button('Visit website');active=false;await contact.props.onPress();assert.equal(contacts,0);ready.render();assert.equal(ready.nodes.length,0);
});
