import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {createOfferInterviewWorkspace} from '../src/interview/offer-interview-workspace.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
const source={role:'agent',data:{buyer1:'QA Buyer'},recovered:false},receipt={id:'qa',last_updated:'version'};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture(overrides={}){
 const slots=[],effects=[],cleanups=new Map(),setups=new Map(),nodes=[];let cursor=0,closed=0,updates=0;
 const hooks={...React,useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],value=>{updates++;slots[i]=typeof value==='function'?value(slots[i]):value;}];},useRef:initial=>{const i=cursor++;if(!(i in slots))slots[i]={current:initial};return slots[i];},useEffect:(fn,deps)=>{const i=cursor++,old=slots[i];if(!old||deps.some((d,j)=>d!==old[j])){slots[i]=deps;setups.set(i,fn);effects.push(()=>{cleanups.get(i)?.();const cleanup=fn();if(cleanup)cleanups.set(i,cleanup);});}}};
 const interview={key:'fixed-context',open:async()=>source,save:async()=>receipt,getSnapshot:()=>({...source,recovered:false}),acknowledgeRecovery:async()=>{},dispose(){},...overrides.interview};
 const props={interview,onClose:()=>closed++,...overrides};props.interview=interview;
 const Screen='OfferInterviewScreen',Component=createOfferInterviewWorkspace({React:hooks,colors,OfferInterviewScreen:Screen,...Object.fromEntries(['SafeAreaView','View','Text','Pressable','ActivityIndicator'].map(x=>[x,x]))});
 const visit=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(visit);nodes.push(e);visit(e.props?.children);};
 const ui={props,nodes,updates:()=>updates,closed:()=>closed,render(){cursor=0;nodes.length=0;visit(Component(props));while(effects.length)effects.shift()();return ui;},unmount(){for(const cleanup of cleanups.values())cleanup();},replay(){for(const cleanup of cleanups.values())cleanup();for(const [i,fn]of setups){const cleanup=fn();if(cleanup)cleanups.set(i,cleanup);}},button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),screen:()=>nodes.find(n=>n.type===Screen),text:()=>nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).filter(v=>typeof v==='string').join(' '),async settle(){await new Promise(resolve=>setTimeout(resolve,0));return ui.render();}};
 return ui.render();
}
test('loading precedes owned data hydration and shows native retry without provider details',async()=>{
 const gate=deferred(),ui=fixture({interview:{open:()=>gate.promise}});assert.match(ui.text(),/Loading your offer/);assert.equal(ui.screen(),undefined);gate.reject(Error('private-provider-details'));await ui.settle();assert.match(ui.text(),/could not be opened/);assert.doesNotMatch(ui.text(),/private-provider/);assert.ok(ui.button('Try again'));ui.button('Back to your workspace').props.onPress();assert.equal(ui.closed(),1);
});
test('loaded native screen receives complete data and confirmed save remains confirmed after refresh fails',async()=>{
 let saved;const ui=fixture({onSaved:async()=>{throw Error('refresh');},interview:{save:async payload=>{saved=payload;return receipt;}}});await ui.settle();assert.deepEqual(ui.screen().props.initialOfferData,source.data);assert.equal(await ui.screen().props.onSave({data:source.data}),receipt);assert.deepEqual(saved,{data:source.data});assert.equal(ui.screen().key,'fixed-context');
});
test('review saves first and sends the exact saved identity/version to native documents',async()=>{
 const calls=[];const ui=fixture({onReview:async payload=>calls.push(['review',payload]),interview:{save:async()=>{calls.push(['save']);return receipt;}}});await ui.settle();await ui.screen().props.onReview({data:source.data});assert.equal(calls[0][0],'save');assert.equal(calls[1][0],'review');assert.equal(calls[1][1].offerId,receipt.id);assert.equal(calls[1][1].expectedLastUpdated,receipt.last_updated);
 const failed=fixture({onReview:async()=>calls.push(['wrong']),interview:{save:async()=>{throw Error('unconfirmed');}}});await failed.settle();await assert.rejects(failed.screen().props.onReview({data:source.data}));assert.equal(calls.length,2);
});
test('recovered offer is visible with writes disabled until explicit acknowledgement and repeated taps share one action',async()=>{
 const gate=deferred();let count=0;const ui=fixture({onReview:async()=>{},interview:{open:async()=>({...source,recovered:true}),acknowledgeRecovery:async()=>{count++;await gate.promise;}}});await ui.settle();assert.match(ui.text(),/last save was recovered/);assert.ok(ui.screen());assert.equal(ui.screen().props.onSave,undefined);assert.equal(ui.screen().props.onReview,undefined);const button=ui.button('Continue recovered draft'),a=button.props.onPress();await button.props.onPress();assert.equal(count,1);gate.resolve();await a;ui.render();assert.equal(typeof ui.screen().props.onSave,'function');assert.equal(typeof ui.screen().props.onReview,'function');assert.equal(ui.screen().key,'fixed-context');
});
test('failed acknowledgement retains the edit lock and exposes safe retry text',async()=>{
 const ui=fixture({interview:{open:async()=>({...source,recovered:true}),acknowledgeRecovery:async()=>{throw Error('private-failure');}}});await ui.settle();await ui.button('Continue recovered draft').props.onPress();ui.render();assert.match(ui.text(),/could not be cleared/);assert.doesNotMatch(ui.text(),/private-failure/);assert.equal(ui.screen().props.onSave,undefined);
});
test('unmounted or replaced context cannot render late private data or emit late acknowledgement updates',async()=>{
 const gate=deferred();let disposed=0;const ui=fixture({interview:{open:()=>gate.promise,dispose:()=>disposed++}});ui.unmount();const before=ui.updates();gate.resolve(source);await ui.settle();assert.equal(ui.updates(),before);assert.equal(disposed,1);
 const ack=deferred(),other=fixture({interview:{open:async()=>({...source,recovered:true}),acknowledgeRecovery:()=>ack.promise}});await other.settle();const pending=other.button('Continue recovered draft').props.onPress();other.unmount();const updates=other.updates();ack.resolve();await pending;assert.equal(other.updates(),updates);
});
test('changing logical context hides previous data immediately and disposes its old session',async()=>{
 let disposed=0;const ui=fixture({interview:{dispose:()=>disposed++}});await ui.settle();assert.ok(ui.screen());const gate=deferred();ui.props.interview={...ui.props.interview,key:'next-context',open:()=>gate.promise};ui.render();assert.equal(ui.screen(),undefined);await Promise.resolve();assert.equal(disposed,1);gate.resolve({...source,data:{buyer1:'Other QA Buyer'}});await ui.settle();assert.equal(ui.screen().key,'next-context');assert.equal(ui.screen().props.initialOfferData.buyer1,'Other QA Buyer');
});
test('without native document adapters the screen never claims completed packet or web navigation',async()=>{
 const ui=fixture();await ui.settle();assert.equal(ui.screen().props.onReview,undefined);assert.equal(ui.screen().props.onChooseDocument,undefined);assert.doesNotMatch(ui.text(),/sent|delivered|website|browser/i);
});

test('native document actions are fixed to the active interview and review retains the actual PDF payload',async()=>{
 let pickerGuard,previewGuard,reviewed;const documents=[{name:'QA.pdf',base64:'fictional-pdf'}];const ui=fixture({onChooseDocument:async(field,guards)=>{pickerGuard=guards.isCurrent;return [];},onPreviewAttachment:async(doc,guards)=>{previewGuard=guards.isCurrent;},onReview:async payload=>{reviewed=payload;}});await ui.settle();await ui.screen().props.onChooseDocument({id:'uploadedDisclosureDocs'});await ui.screen().props.onPreviewAttachment({name:'QA.pdf',bytes:new Uint8Array([1])});assert.equal(pickerGuard(),true);assert.equal(previewGuard(),true);await ui.screen().props.onReview({data:source.data,uploadedDisclosureDocs:documents});assert.equal(reviewed.uploadedDisclosureDocs,documents);ui.unmount();assert.equal(pickerGuard(),false);assert.equal(previewGuard(),false);
});

test('prepared offer opens its saved packet and never mounts an editable interview or saves first',async()=>{const calls=[],saved={...source,id:'qa-id',version:'qa-version',prepared:true};const ui=fixture({onOpenPreparedPacket:async input=>calls.push(input),interview:{open:async()=>saved,getSnapshot:()=>saved,save:async()=>{throw Error('Must not save prepared packet');}}});await ui.settle();assert.equal(ui.screen(),undefined);assert.match(ui.text(),/saved packet is available/);await ui.button('Open saved packet').props.onPress();assert.deepEqual(calls,[{offerId:'qa-id',expectedLastUpdated:'qa-version'}]);});
test('prepared recovery must acknowledge the existing create before opening and repeated taps share one action',async()=>{let ack=0,opened=0;const gate=deferred(),saved={...source,id:'qa-id',version:'qa-version',prepared:true,recovered:true};const ui=fixture({onOpenPreparedPacket:async()=>opened++,interview:{open:async()=>saved,getSnapshot:()=>saved,acknowledgeRecovery:async()=>{ack++;await gate.promise;}}});await ui.settle();const button=ui.button('Open saved packet'),pending=button.props.onPress();await button.props.onPress();assert.equal(ack,1);assert.equal(opened,0);gate.resolve();await pending;assert.equal(opened,1);assert.equal(ui.screen(),undefined);});

test('in-progress preparation never claims that a completed PDF is available',async()=>{const saved={...source,id:'qa-id',version:'qa-version',prepared:true,preparationInProgress:true};const ui=fixture({onOpenPreparedPacket:async()=>{},interview:{open:async()=>saved,getSnapshot:()=>saved}});await ui.settle();assert.match(ui.text(),/offer is being prepared/);assert.doesNotMatch(ui.text(),/packet is available/);assert.ok(ui.button('Check saved packet'));assert.equal(ui.screen(),undefined);});

test('development effect replay retains its live interview while real unmount disposes it',async()=>{let disposed=0;const ui=fixture({interview:{dispose:()=>disposed++}});ui.replay();await ui.settle();assert.equal(disposed,0);assert.ok(ui.screen());ui.unmount();await Promise.resolve();assert.equal(disposed,1);});
