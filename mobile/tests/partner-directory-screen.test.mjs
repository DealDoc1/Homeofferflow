import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {createPartnerDirectoryScreen} from '../src/partners/partner-directory-screen.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
const partner={id:'qa',name:'QA Company',category:'Title / closing',categoryKey:'title',market:'North Texas',placement:'Founding Partner · Premier Partner',description:'Approved public text',contact:'QA Representative',website:'https://example.test/',websiteLabel:'Visit website',phone:'tel:+12145550123',headshot:'https://example.test/photo',logo:'https://example.test/logo'};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function render({loadDirectory=async()=>[partner],openContact=async()=>{},...props}={}){
 const slots=[],effects=new Map(),updates=[],nodes=[];let cursor=0,pending=[];
 const api={...React,useRef:value=>{const i=cursor++;return slots[i]||(slots[i]={current:value});},useState:value=>{const i=cursor++;if(!(i in slots))slots[i]=value;return [slots[i],next=>{updates.push(next);slots[i]=typeof next==='function'?next(slots[i]):next;}];},useEffect:(fn,deps)=>{const i=cursor++,old=effects.get(i);if(!old||deps.some((v,j)=>v!==old.deps[j]))pending.push(()=>{old?.cleanup?.();effects.set(i,{deps,fn,cleanup:fn()});});}};
 const Component=createPartnerDirectoryScreen({React:api,colors,BackHandler:{addEventListener:()=>({remove(){}})},loadDirectory,openContact,...Object.fromEntries(['SafeAreaView','ScrollView','View','Text','TextInput','Pressable','Image','ActivityIndicator'].map(key=>[key,key]))});
 const walk=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(walk);nodes.push(e);walk(e.props.children);};
 const ui={props:{contextKey:'owner-1',onBack:()=>{},...props},nodes,updates,render(next){if(next)ui.props={...ui.props,...next};cursor=0;nodes.length=0;walk(Component(ui.props));ui.text=nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).join(' ');const jobs=pending;pending=[];jobs.forEach(fn=>fn());return ui;},button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),unmount(){for(const e of effects.values())e.cleanup?.();},replay(){for(const e of effects.values()){e.cleanup?.();e.cleanup=e.fn();}}};
 return ui.render();
}

test('native directory shows approved cards and service/search controls in the canonical colors',async()=>{
 let reads=0,calls=0;const ui=render({loadDirectory:async()=>{reads++;return [partner];},openContact:async()=>calls++});await tick();ui.render();
 assert.equal(reads,1);assert.equal(calls,0);assert.match(ui.text,/QA Company/);assert.match(ui.text,/Founding Partner · Premier Partner/);assert.match(ui.text,/choose any qualified provider independently/);assert.doesNotMatch(ui.text,/beta partner|core partner/i);
 const input=ui.nodes.find(n=>n.type==='TextInput');assert.equal(input.props.style.color,'#ffffff');assert.equal(input.props.placeholderTextColor,colors.muted);
 assert.match(ui.button('Visit website — QA Company').props.accessibilityHint,/browser/);assert.match(ui.button('Call QA Representative').props.accessibilityHint,/No call is placed automatically/);
 input.props.onChangeText('Sherman');ui.render();assert.match(ui.text,/No providers match/);ui.button('Clear provider filters').props.onPress();ui.render();assert.match(ui.text,/QA Company/);
 ui.button('Roofing').props.onPress();ui.render();assert.doesNotMatch(ui.text,/QA Company/);ui.button('All services').props.onPress();ui.render();assert.match(ui.text,/QA Company/);
});
test('refresh failure preserves existing profiles, filters and an explicit retry',async()=>{
 let reads=0;const ui=render({loadDirectory:async()=>{if(++reads>1)throw Error('PRIVATE');return [partner];}});await tick();ui.render();
 ui.nodes.find(n=>n.type==='TextInput').props.onChangeText('QA');ui.render();await ui.button('Refresh providers').props.onPress();ui.render();assert.match(ui.text,/QA Company/);assert.match(ui.text,/may be out of date/);assert.doesNotMatch(ui.text,/PRIVATE/);assert.equal(ui.nodes.find(n=>n.type==='TextInput').props.value,'QA');assert.ok(ui.button('Refresh providers'));
});
test('empty and unavailable states never imply successful data loading',async()=>{
 const empty=render({loadDirectory:async()=>[]});await tick();empty.render();assert.match(empty.text,/No active provider profiles/);
 const failed=render({loadDirectory:async()=>{throw Error('PRIVATE');}});await tick();failed.render();assert.match(failed.text,/unavailable right now/);assert.doesNotMatch(failed.text,/No active provider profiles|PRIVATE/);
});
test('back immediately aborts loading and suppresses all late results and stale contact taps',async()=>{
 let finish,signal,back=0;const ui=render({onBack:()=>back++,loadDirectory:options=>{signal=options.signal;return new Promise(r=>finish=r);}});
 ui.button('Back to your workspace').props.onPress();assert.equal(back,1);assert.equal(signal.aborted,true);const before=ui.updates.length;finish([partner]);await tick();assert.equal(ui.updates.length,before);ui.render();assert.equal(ui.nodes.length,0);
 let calls=0;const ready=render({openContact:async()=>calls++});await tick();ready.render();const action=ready.button('Call QA Representative');ready.button('Back to your workspace').props.onPress();await action.props.onPress();assert.equal(calls,0);
});
test('strict effect replay coalesces loading and account lifetime invalidation discards results',async()=>{
 let reads=0,finish;const ui=render({loadDirectory:()=>{reads++;return new Promise(r=>finish=r);}});ui.replay();await tick();assert.equal(reads,1);finish([partner]);await tick();ui.render();assert.match(ui.text,/QA Company/);
 let current=true,resolve;const changed=render({isCurrent:()=>current,loadDirectory:()=>new Promise(r=>resolve=r)});current=false;const before=changed.updates.length;resolve([partner]);await tick();assert.equal(changed.updates.length,before);changed.render();assert.equal(changed.nodes.length,0);
});
test('contact openings share a single lane and failures expose no diagnostics',async()=>{
 let finish,calls=0;const ui=render({openContact:()=>{calls++;return new Promise((_,reject)=>finish=reject);}});await tick();ui.render();const first=ui.button('Call QA Representative').props.onPress();await ui.button('Visit website — QA Company').props.onPress();assert.equal(calls,1);finish(Error('PRIVATE'));await first;ui.render();assert.match(ui.text,/contact action could not be opened/);assert.doesNotMatch(ui.text,/PRIVATE/);
});
test('broken images disappear without hiding provider contact details',async()=>{
 const ui=render();await tick();ui.render();ui.nodes.find(n=>n.type==='Image').props.onError();ui.render();assert.equal(ui.nodes.filter(n=>n.type==='Image').length,1);assert.match(ui.text,/QA Company/);assert.ok(ui.button('Call QA Representative'));
});
