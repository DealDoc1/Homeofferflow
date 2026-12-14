import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {createNativeOfferFlowScreen} from '../src/interview/native-offer-flow-screen.mjs';
const Component=createNativeOfferFlowScreen({React:{...React,useState:fn=>[fn(),()=>{}],useEffect:()=>{}},OfferInterviewWorkspace:'Interview',PacketReviewScreen:'Packet',OfferReviewScreen:'Detail',SavedDisclosureChoiceScreen:'Disclosures'});
function fixture(state){const flow={interview:{key:'owned'},addressLookup:{},onChooseDocument(){},onPreviewAttachment(){},review(){},resumePacket(){},saved(){},openSaved(){},getState:()=>state};return {flow,node:Component({flow,onClose(){},onOpenCompletedPdf(){}})};}
test('native route mounts the full owned interview with actual document and address adapters',()=>{const {flow,node}=fixture({phase:'interview'});assert.equal(node.type,'Interview');assert.equal(node.props.onReview,flow.review);assert.equal(node.props.onOpenPreparedPacket,flow.resumePacket);assert.equal(node.props.addressLookup,flow.addressLookup);assert.equal(node.props.onChooseDocument,flow.onChooseDocument);});
test('review receives its private controller and saved-status route without a browser callback',()=>{const review={}, {flow,node}=fixture({phase:'review',review,iabsAvailable:true});assert.equal(node.type,'Packet');assert.equal(node.props.review,review);assert.equal(node.props.onCheckSaved,flow.openSaved);assert.equal(node.props.iabsAvailable,true);});
test('saved status has native retry and signed PDF actions and never loops into website continuation',()=>{const detail={status:'ready'}, {flow,node}=fixture({phase:'detail',detail});assert.equal(node.type,'Detail');assert.equal(node.props.review,detail);assert.equal(node.props.onRetry,flow.openSaved);assert.equal(node.props.onContinue,undefined);assert.equal(typeof node.props.onOpenCompletedPdf,'function');});

test('native disclosure route receives its controller and saved-offer recovery callback',()=>{const choice={}, {flow,node}=fixture({phase:'disclosures',choice});assert.equal(node.type,'Disclosures');assert.equal(node.props.choice,choice);assert.equal(node.props.onOpenSaved,flow.openSaved);});

test('Android back stays in native navigation and cannot leave an in-flight choice save',()=>{let handler,closed=0,busy=true;const cleanups=[];const Local=createNativeOfferFlowScreen({React:{...React,useState:fn=>[fn(),()=>{}],useEffect:fn=>{const cleanup=fn();if(cleanup)cleanups.push(cleanup);}},BackHandler:{addEventListener:(event,fn)=>{assert.equal(event,'hardwareBackPress');handler=fn;return {remove(){handler=null;}};}},SavedDisclosureChoiceScreen:'Disclosures'}),state={phase:'disclosures',choice:{getState:()=>({busy})}},flow={getState:()=>state,subscribe:()=>()=>{}};Local({flow,onClose:()=>closed++});assert.equal(handler(),true);assert.equal(closed,0);busy=false;handler();assert.equal(closed,1);cleanups.forEach(fn=>fn());assert.equal(handler,null);});

test('native saved details receive provider refresh and unsigned-copy actions without a website route',()=>{const refresh=()=>{},unsigned=()=>{},flow={getState:()=>({phase:'detail',detail:{status:'ready'}})},node=Component({flow,onRefreshStatus:refresh,onOpenUnsignedPdf:unsigned});assert.equal(node.props.onRefreshStatus,refresh);assert.equal(node.props.onOpenUnsignedPdf,unsigned);assert.equal(node.props.onContinue,undefined);});

test('Android packet Back consumes stale phase and disposed-controller events without leaving the route',()=>{
 let handler,closed=0,disposed=false,busy=true;const cleanups=[];
 const review={getState:()=>{if(disposed)throw Error('closed');return {busy};}};
 let state={phase:'review',review};
 const flow={getState:()=>{if(disposed)throw Error('closed');return state;},subscribe:()=>()=>{}};
 const Local=createNativeOfferFlowScreen({React:{...React,useState:fn=>[fn(),()=>{}],useEffect:fn=>{const cleanup=fn();if(cleanup)cleanups.push(cleanup);}},PacketReviewScreen:'Packet',BackHandler:{addEventListener:(_,fn)=>{handler=fn;return {remove(){}};}}});
 Local({flow,onClose:()=>closed++});
 assert.equal(handler(),true);assert.equal(closed,0);
 state={phase:'detail'};assert.equal(handler(),true);assert.equal(closed,0);
 state={phase:'review',review};disposed=true;assert.doesNotThrow(()=>handler());assert.equal(closed,0);
 disposed=false;busy=false;assert.equal(handler(),true);assert.equal(closed,1);
 cleanups.forEach(fn=>fn());
});
