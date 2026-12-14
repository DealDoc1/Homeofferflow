import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {createNativeAddressInput} from '../src/interview/address-input.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
const token='11111111-1111-4111-8111-111111111111',deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(overrides={}){
 const slots=[],effects=[],cleanups=new Map(),nodes=[],selected=[];let cursor=0,updates=0;
 const hooks={...React,useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],value=>{updates++;slots[i]=typeof value==='function'?value(slots[i]):value;}];},useRef:initial=>{const i=cursor++;if(!(i in slots))slots[i]={current:initial};return slots[i];},useEffect:(fn,deps)=>{const i=cursor++,old=slots[i];if(!old||deps.some((d,j)=>d!==old[j])){slots[i]=deps;effects.push(()=>{cleanups.get(i)?.();const cleanup=fn();if(cleanup)cleanups.set(i,cleanup);});}}};
 const lookup={available:async()=>true,suggest:async()=>[{placeId:'QA',label:'100 QA Way, Sherman, TX'}],details:async()=>({placeId:'QA',formattedAddress:'100 QA Way, Sherman, TX',components:[]}),createSessionToken:()=>token,...overrides.lookup};
 const props={fieldId:'propAddress',value:'',inputProps:{accessibilityLabel:'Property Address',style:{color:colors.ink}},onChangeText:value=>{props.value=value;},onSelectAddress:value=>selected.push(value),debounceMs:0,...overrides,lookup};
 const Component=createNativeAddressInput({React:hooks,colors,...Object.fromEntries(['View','Text','TextInput','Pressable'].map(k=>[k,k]))});
 const visit=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(visit);nodes.push(e);visit(e.props?.children);};
 const ui={props,nodes,selected,updates:()=>updates,render(){cursor=0;nodes.length=0;visit(Component(props));while(effects.length)effects.shift()();return ui;},unmount(){for(const cleanup of cleanups.values())cleanup();},input:()=>nodes.find(n=>n.type==='TextInput'),button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),text:()=>nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).filter(v=>typeof v==='string').join(' '),async settle(){await new Promise(resolve=>setTimeout(resolve,5));return ui.render();},type(value){ui.input().props.onChangeText(value);ui.render();return ui;}};
 return ui.render();
}
test('native address input retains white text, full street autofill and accessible suggestion attribution',async()=>{
 const ui=fixture();assert.equal(ui.input().props.style.color,'#ffffff');assert.equal(ui.input().props.accessibilityRole,'combobox');assert.equal(ui.input().props.autoComplete,'street-address');assert.equal(ui.input().props.textContentType,'fullStreetAddress');ui.type('100 QA');await ui.settle();assert.equal(ui.input().props.accessibilityState.expanded,true);const item=ui.button('Use address: 100 QA Way, Sherman, TX');assert.ok(item);assert.ok(item.props.style.minHeight>=48);const attribution=ui.nodes.find(n=>n.props.accessibilityLabel==='Google Maps');assert.equal(attribution.props.numberOfLines,1);assert.equal(attribution.props.style.fontWeight,'400');assert.equal(attribution.props.style.color,'#ffffff');await item.props.onPress();ui.render();assert.equal(ui.selected.length,1);assert.match(ui.text(),/Address selected/);
});
test('manual entry remains editable when capability is off and exposes safe retry',async()=>{
 let queries=0;const ui=fixture({lookup:{available:async()=>false,suggest:async()=>{queries++;}}});ui.type('100 Manual');await ui.settle();assert.equal(queries,0);assert.equal(ui.input().props.editable,true);assert.equal(ui.input().props.value,'100 Manual');assert.match(ui.text(),/enter the complete address/);assert.ok(ui.button('Try address search again'));assert.doesNotMatch(ui.text(),/Google Maps/);
});
test('repeated typing keeps one field identity and the typed-address action dismisses only suggestions',async()=>{
 const ui=fixture(),type=ui.input().type;for(const text of ['1','10','100','100 Q','100 QA']){ui.type(text);assert.equal(ui.input().type,type);assert.equal(ui.input().props.value,text);}await ui.settle();ui.button('Use the address I typed').props.onPress();ui.render();assert.equal(ui.input().props.value,'100 QA');assert.equal(ui.input().props.accessibilityState.expanded,false);assert.equal(ui.selected.length,0);
});
test('manual companion edits invalidate in-flight address details before they overwrite the location',async()=>{
 const gate=deferred(),ui=fixture({contextKey:'original',lookup:{details:()=>gate.promise}});ui.type('100 QA');await ui.settle();const selection=ui.button('Use address: 100 QA Way, Sherman, TX').props.onPress();ui.props.contextKey='manually changed county';ui.render();gate.resolve({placeId:'QA',formattedAddress:'Stale',components:[]});assert.equal(await selection,false);ui.render();assert.equal(ui.selected.length,0);assert.equal(ui.input().props.value,'100 QA');
});
test('save/review lock disables input and aborts late detail selection without hiding the typed value',async()=>{
 const gate=deferred(),ui=fixture({lookup:{details:()=>gate.promise}});ui.type('100 QA');await ui.settle();const selection=ui.button('Use address: 100 QA Way, Sherman, TX').props.onPress();ui.props.disabled=true;ui.render();assert.equal(ui.input().props.editable,false);assert.equal(ui.input().props.value,'100 QA');gate.resolve({placeId:'QA',formattedAddress:'Stale',components:[]});assert.equal(await selection,false);assert.equal(ui.selected.length,0);ui.props.disabled=false;ui.render();assert.equal(ui.input().props.accessibilityState.expanded,false);
});
test('changing account lookup hides old suggestions immediately and late unmounted work cannot update UI',async()=>{
 const ui=fixture();ui.type('100 QA');await ui.settle();assert.ok(ui.button('Use address: 100 QA Way, Sherman, TX'));ui.props.lookup={...ui.props.lookup};ui.render();assert.equal(ui.button('Use address: 100 QA Way, Sherman, TX'),undefined);
 const gate=deferred(),other=fixture({lookup:{suggest:()=>gate.promise}});other.type('200 QA');await other.settle();other.unmount();const updates=other.updates();gate.resolve([{placeId:'QA',label:'Private old account'}]);await other.settle();assert.equal(other.updates(),updates);assert.doesNotMatch(other.text(),/Private old account/);
});
