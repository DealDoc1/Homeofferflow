import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync}from'node:fs';import vm from 'node:vm';
import {offerCardHost} from './helpers/offer-card-host.mjs';
import {createContractTimelineModel} from '../src/data/contract-timeline.mjs';
const offer={id:'22222222-2222-4222-8222-222222222222',property_address:'2 Fictional QA Street',buyer_name:'Buyer QA José 李',offer_price:325000,status:'Generated'};
const props=extra=>({offer,savedOfferMutationsAllowed:true,onOpenOffer:async()=>{},onReuseTerms:async()=>{},onDuplicateOffer:async()=>{},onEditDraft(){},...extra});
test('actual dashboard card opens timeline by saved ID with property/buyer context and no inferred acceptance',async()=>{
 const calls=[],ui=offerCardHost(props({onOpenContractTimeline:async(...args)=>{calls.push(args);return true;}}));
 const button=ui.button('Open contract timeline');assert.ok(button);assert.match(button.props.accessibilityLabel,/2 Fictional QA Street/);assert.match(button.props.accessibilityLabel,/José 李/);assert.equal(button.props.disabled,false);await button.props.onPress();assert.equal(calls[0][0],offer.id);assert.equal(calls[0][1].canEnter(),true);assert.doesNotMatch(ui.text,/Contract accepted|Under contract/);ui.unmount();assert.equal(calls[0][1].canEnter(),false);
 const legacy=offerCardHost(props());assert.equal(legacy.button('Open contract timeline'),undefined);legacy.unmount();
 const stale=offerCardHost(props({savedOfferMutationsAllowed:false,onOpenContractTimeline:async()=>true}));assert.equal(stale.button('Open contract timeline').props.disabled,false);stale.unmount();
});
test('timeline and review share a navigation lock, with accurate disabled/busy states',async()=>{
 let release,entries=0,reviews=0;const ui=offerCardHost(props({onOpenContractTimeline:()=>{entries++;return new Promise(r=>{release=r;});},onOpenOffer:async()=>{reviews++;}}));
 const first=ui.button('Open contract timeline').props.onPress();await ui.button('Open contract timeline').props.onPress();await ui.button('Review saved offer').props.onPress();assert.equal(entries,1);assert.equal(reviews,0);ui.render();assert.equal(ui.button('Opening contract timeline').props.accessibilityState.busy,true);assert.equal(ui.button('Review saved offer').props.disabled,true);release(true);await first;ui.render();assert.equal(ui.button('Open contract timeline').props.disabled,false);ui.unmount();
});
test('pending offer review prevents a competing timeline route',async()=>{
 let release,entries=0;const ui=offerCardHost(props({onOpenOffer:()=>new Promise(r=>{release=r;}),onOpenContractTimeline:async()=>{entries++;return true;}}));const pending=ui.button('Review saved offer').props.onPress();await ui.button('Open contract timeline').props.onPress();ui.render();assert.equal(ui.button('Open contract timeline').props.disabled,true);assert.equal(entries,0);release();await pending;ui.unmount();
});
test('failed or declined timeline entry restores actions and displays only safe retry guidance',async()=>{
 for(const action of [async()=>false,async()=>{throw Error('PRIVATE route or credential');}]){const ui=offerCardHost(props({onOpenContractTimeline:action}));await ui.button('Open contract timeline').props.onPress();ui.render();assert.match(ui.text,/timeline could not be opened/);assert.doesNotMatch(ui.text,/PRIVATE/);assert.equal(ui.button('Open contract timeline').props.disabled,false);assert.ok(ui.nodes.some(n=>n.props.accessibilityRole==='alert'));ui.unmount();}
});
test('card unmount invalidates delayed entry and suppresses late error rendering',async()=>{
 let release,canEnter;const ui=offerCardHost(props({onOpenContractTimeline:(id,options)=>{canEnter=options.canEnter;return new Promise(r=>{release=r;});}}));const pending=ui.button('Open contract timeline').props.onPress();ui.unmount();const updates=ui.changes.length;assert.equal(canEnter(),false);release(false);await pending;assert.equal(ui.changes.length,updates);
});
test('actual root aborts entry after source screen leaves, then transfers lifetime to the opened flow',async()=>{
 const source=readFileSync(new URL('../App.jsx',import.meta.url),'utf8'),code=source.slice(source.indexOf('  const openNativeContractTimeline='),source.indexOf('  const openNativeAmendment='))+'\nopenNativeContractTimeline;';
 let release,visible=true;const ref={current:null},context={useCallback:fn=>fn,session:{user:{id:'11111111-1111-4111-8111-111111111111'}},requestGateRef:{current:{captureAccount:()=>({}),isAccountCurrent:()=>true}},nativeFlowOpenLockRef:{current:false},nativeFlowRef:ref,nativeOfferCacheCleanupRef:{current:new Promise(r=>{release=r;})},iabsPickerCacheCleanupRef:{current:Promise.resolve(true)},createContractTimelineModel,loadContractTimeline(){},saveContractTimeline(){},nativeContractCalendar:{share(){}},supabase:{},setNativeFlow(){}};
 const open=vm.runInNewContext(code,context),pending=open(offer.id,{canEnter:()=>visible});visible=false;release(true);assert.equal(await pending,false);assert.equal(ref.current,null);
 visible=true;context.nativeOfferCacheCleanupRef.current=Promise.resolve(true);assert.equal(await open(offer.id,{canEnter:()=>visible}),true);visible=false;assert.equal(ref.current.flow.isCurrent(),true);ref.current.flow.dispose();assert.equal(ref.current.flow.isCurrent(),false);
 assert.match(source,/onOpenOffer=\{openOfferReview\} onOpenContractTimeline=\{onOpenContractTimeline\}/);
});
