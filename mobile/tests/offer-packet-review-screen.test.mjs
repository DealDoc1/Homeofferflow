import {createOfferPacketReview} from '../src/interview/offer-packet-review.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {createOfferPacketReviewScreen} from '../src/interview/offer-packet-review-screen.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
function fixture(initial){
 let value={phase:'draft',busy:false,includeIabs:false,viewed:false,reviewed:false,readyForDelivery:false,recipients:[],pendingDocuments:[],...initial},notify,slot,cleanup;const calls=[],nodes=[];
 const review={getState:()=>value,subscribe:fn=>{notify=fn;return()=>{notify=null;};},...Object.fromEntries(['prepare','chooseIabs','openPdf','refreshRecipients','acknowledge','send'].map(name=>[name,(...args)=>calls.push([name,...args])]))};
 const Component=createOfferPacketReviewScreen({React:{...React,useState:fn=>[slot??=fn(),next=>slot=next],useEffect:fn=>{cleanup?.();cleanup=fn();}},colors,...Object.fromEntries(['SafeAreaView','ScrollView','View','Text','Pressable'].map(x=>[x,x]))});
 const visit=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(visit);nodes.push(e);visit(e.props?.children);};
 const props={review,iabsAvailable:true,onClose:()=>calls.push(['close']),onCheckSaved:()=>calls.push(['check'])};
 const ui={calls,props,nodes,render(){nodes.length=0;visit(Component(props));return ui;},set(change){value={...value,...change};notify?.(value);return ui.render();},text:()=>nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).join(' '),button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),unmount:()=>cleanup?.()};return ui.render();
}
test('native draft has explicit IABS and allowance copy, and mounting never prepares or sends',()=>{const ui=fixture();assert.deepEqual(ui.calls,[]);assert.match(ui.text(),/normal packet use/);assert.equal(ui.button('Include my saved IABS').props.accessibilityRole,'checkbox');ui.button('Include my saved IABS').props.onPress();ui.button('Prepare packet').props.onPress();assert.deepEqual(ui.calls,[['chooseIabs',true],['prepare']]);assert.equal(ui.button('Send for signature'),undefined);});
test('prepared screen shows actual recipients, pending disclosure and disables delivery until reviewed PDF',()=>{const ui=fixture({phase:'prepared',recipients:[{id:'1',name:'QA Buyer',email:'qa@example.com'}],pendingDocuments:['seller_disclosure'],readyForDelivery:true});assert.match(ui.text(),/QA Buyer.*qa@example.com/s);assert.match(ui.text(),/not included/);assert.match(ui.text(),/same time/);assert.equal(ui.button('Send for signature').props.disabled,true);assert.equal(ui.button('I reviewed the PDF and signature recipients').props.disabled,true);ui.button('Open packet PDF').props.onPress();ui.set({viewed:true,reviewed:true});assert.equal(ui.button('Send for signature').props.disabled,false);ui.button('Send for signature').props.onPress();assert.deepEqual(ui.calls,[['openPdf'],['send']]);});
test('busy and uncertain results prevent duplicate actions and retain a saved-status route',()=>{const ui=fixture({phase:'sending',busy:true});assert.equal(ui.button('Back to your workspace').props.disabled,true);assert.match(ui.text(),/Sending invitations/);ui.set({phase:'delivery-unconfirmed',busy:false,error:'Check saved signing status.'});assert.equal(ui.button('Send for signature'),undefined);ui.button('Check saved packet').props.onPress();assert.deepEqual(ui.calls,[['check']]);assert.doesNotMatch(ui.text(),/invitations were sent/);});
test('confirmed sent status is distinct from completed signing and native styles retain readable brand colors',()=>{const ui=fixture({phase:'sent',deliveryState:'sent'});assert.match(ui.text(),/invitations were sent/);ui.set({deliveryState:'signed'});assert.match(ui.text(),/request is complete/);assert.equal(ui.nodes.find(n=>n.type==='SafeAreaView').props.style.backgroundColor,colors.paper);ui.unmount();});

test('saved recovery is an explicit read and never offers a preparation or delivery action',()=>{const ui=fixture({phase:'saved'});ui.props.review.recover=()=>ui.calls.push(['recover']);ui.render();assert.equal(ui.button('Prepare packet'),undefined);assert.equal(ui.button('Send for signature'),undefined);assert.deepEqual(ui.calls,[]);ui.button('Check saved packet').props.onPress();assert.deepEqual(ui.calls,[['recover']]);ui.set({phase:'tracked'});assert.ok(ui.button('Open saved offer'));assert.match(ui.text(),/existing document or signing record/);});
test('a preparation retry keeps its original IABS choice locked and recovery progress is announced',()=>{const ui=fixture({phase:'draft',retryLocked:true,includeIabs:true});assert.equal(ui.button('Include my saved IABS').props.disabled,true);ui.set({phase:'recovering',busy:true});assert.match(ui.text(),/Checking the saved packet/);assert.equal(ui.button('Check saved packet').props.disabled,true);});

test('prepared review offers native unsigned printing/sharing without implying invitations or PDF review',()=>{
 const ui=fixture({phase:'prepared'});ui.props.review.outputPdf=action=>ui.calls.push(['output',action]);ui.render();assert.match(ui.text(),/hand signatures/);assert.match(ui.text(),/does not send signature invitations or confirm PDF review/);ui.button('Print unsigned packet').props.onPress();ui.button('Share unsigned packet').props.onPress();assert.deepEqual(ui.calls,[['output','print'],['output','share']]);assert.equal(ui.button('Send for signature').props.disabled,true);ui.set({busy:true});assert.equal(ui.button('Print unsigned packet').props.disabled,true);ui.set({phase:'sent',busy:false});assert.equal(ui.button('Print unsigned packet'),undefined);
});

test('callbacks captured before redraw cannot navigate or output while a packet action is busy',()=>{
 const ui=fixture({phase:'prepared'});ui.props.review.outputPdf=action=>ui.calls.push(['output',action]);ui.render();
 const back=ui.button('Back to your workspace').props.onPress;
 const check=ui.button('Check saved packet').props.onPress;
 const print=ui.button('Print unsigned packet').props.onPress;
 const original=ui.props.review.getState;
 ui.props.review.getState=()=>({...original(),busy:true});
 back();check();print();assert.deepEqual(ui.calls,[]);
 ui.props.review.getState=original;back();assert.deepEqual(ui.calls,[['close']]);ui.unmount();
});
test('disabled, changed-phase and disposed review callbacks cannot perform stale actions',()=>{
 const ui=fixture({phase:'prepared',readyForDelivery:false});
 const send=ui.button('Send for signature').props.onPress;
 const open=ui.button('Open packet PDF').props.onPress;
 const back=ui.button('Back to your workspace').props.onPress;
 send();assert.deepEqual(ui.calls,[]);
 ui.set({phase:'sent'});open();back();assert.deepEqual(ui.calls,[]);
 ui.props.review.getState=()=>{throw Error('Packet review closed.');};
 assert.doesNotThrow(()=>{open();back();});assert.deepEqual(ui.calls,[]);ui.unmount();
});


test('actual pending print keeps captured screen navigation blocked until native output settles',async()=>{
 const id='22222222-2222-4222-8222-222222222222',packetFingerprint='a'.repeat(64);
 let finish,outputs=0,sends=0;
 const pending=new Promise(resolve=>finish=resolve);
 const review=createOfferPacketReview({input:{offerId:id,expectedLastUpdated:'draft'},services:{
  prepare:async()=>({id,last_updated:'prepared',packetFingerprint,bytes:new TextEncoder().encode('%PDF-QA'),packetGenerated:true,usageRecorded:true,signaturesRequested:false}),
  manifest:async()=>({offerId:id,last_updated:'prepared',packetFingerprint,recipients:[],pendingDocuments:[],readyForDelivery:true}),
  preview:async()=>{outputs++;await pending;return {dialogOpened:true};},send:async()=>{sends++;},
 }});
 await review.prepare();
 const ui=fixture();ui.props.review=review;ui.render();
 const back=ui.button('Back to your workspace').props.onPress,check=ui.button('Check saved packet').props.onPress;
 const printing=ui.button('Print unsigned packet').props.onPress();
 assert.equal(review.getState().busy,true);back();check();assert.deepEqual(ui.calls,[]);
 finish();assert.equal(await printing,true);assert.equal(outputs,1);assert.equal(sends,0);
 assert.equal(review.getState().viewed,false);assert.equal(review.getState().reviewed,false);
 back();assert.deepEqual(ui.calls,[['close']]);ui.unmount();review.dispose();
});
