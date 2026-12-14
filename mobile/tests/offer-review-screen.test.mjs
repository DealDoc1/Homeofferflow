import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import test from 'node:test';
import {describeSigningRefreshResult} from '../src/data/signing-refresh-message.mjs';
import {projectOfferReview} from '../src/api/offer-details.mjs';
import { HOME_OFFER_FLOW_COLORS as colors } from '../src/theme/homeofferflow-colors.mjs';
const require = createRequire(import.meta.url);
const React = require('react');
const { transformSync } = require('@babel/core');
const jsx = require('@babel/plugin-transform-react-jsx');
const source = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const screen = source.slice(source.indexOf('function OfferReviewScreen('), source.indexOf('function AgentOnboardingButton('));
const compiled = transformSync(screen + '\nOfferReviewScreen;', { babelrc: false, configFile: false, plugins: [[jsx, { runtime: 'classic' }]] }).code;
const styles = vm.runInNewContext(source.slice(source.indexOf('const styles = StyleSheet.create(')) + '\nstyles;', { colors, StyleSheet: { create: x => x, absoluteFillObject: {} } });
function render(props) {
  const stateChanges=[],nodes=[],slots=[],cleanups=new Map();let cursor=0;
  const context={React,colors,styles,describeSigningRefreshResult,CompletionPartnerPanel:'CompletionPartnerPanel',BackHandler:{addEventListener:()=>({remove(){}})},
    useState:value=>{const i=cursor++;if(!(i in slots))slots[i]=value;return [slots[i],next=>{stateChanges.push(next);slots[i]=typeof next==='function'?next(slots[i]):next;}];},
    useRef:value=>{const i=cursor++;if(!(i in slots))slots[i]={current:value};return slots[i];},
    useEffect:(fn,deps)=>{const i=cursor++,old=slots[i];if(!old||deps.some((value,j)=>value!==old[j])){slots[i]=deps;cleanups.get(i)?.();const cleanup=fn();if(cleanup)cleanups.set(i,cleanup);}},
    ...Object.fromEntries(['SafeAreaView','View','Text','Pressable','ScrollView','ActivityIndicator'].map(x=>[x,x]))};
  const Component=vm.runInNewContext(compiled,context);
  const visit=element=>{if(!element||typeof element!=='object')return;if(Array.isArray(element))return element.forEach(visit);nodes.push(element);visit(element.props?.children);};
  const ui={nodes,stateChanges,props,render(next){if(next)ui.props=next;cursor=0;nodes.length=0;visit(Component(ui.props));ui.text=nodes.filter(x=>x.type==='Text').map(x=>x.props.children).flat().filter(x=>typeof x==='string').join(' ');return ui;},unmount:()=>{for(const fn of cleanups.values())fn();},button:label=>nodes.find(x=>x.type==='Pressable'&&x.props.accessibilityLabel===label)};
  return ui.render();
}

const ready = { status: 'ready', offer: { id: 'offer' }, detail: { address: '12 Example Street', status: 'Draft - not sent', completedPdfAvailable: false, sections: [{ title: 'Buyer', fields: [{ label: 'Buyer name', value: '李 Sample' }] }] } };

test('actual saved-offer screen renders the recovered price including cents in Saved terms',()=>{
 const detail=projectOfferReview({offerId:'offer',offer:{id:'offer',offer_price:0,status:'Draft',offer_data:{offerPrice:'$425,000.25'}}},'offer');
 const result=render({review:{...ready,detail}});
 assert.match(result.text,/Saved terms/);assert.match(result.text,/\$425,000\.25/);
 assert.doesNotMatch(result.text,/Price not set/);
});

test('loading and failure screens keep a native back route and meaningful retry', () => {
  let back = 0; let retry = 0;
  const loading = render({ review: { status: 'loading' }, onBack: () => back++ });
  assert.match(loading.text, /Loading saved offer details/);
  loading.button('Back to your offers').props.onPress(); assert.equal(back, 1);
  const failed = render({ review: { status: 'error', error: 'Connection unavailable' }, onRetry: () => retry++ });
  assert.match(failed.text, /Connection unavailable/);
  failed.button('Retry loading saved offer details').props.onPress(); assert.equal(retry, 1);
});

test('actual review JSX renders saved fields without opening a browser or inventing PDF access', () => {
  let continued = 0;
  const result = render({ review: ready, onContinue: async () => continued++ });
  assert.match(result.text, /12 Example Street/); assert.match(result.text, /李 Sample/);
  assert.equal(continued, 0);
  assert.equal(result.button('Open completed offer PDF'), undefined);
  assert.equal(result.button('Continue this offer in HomeOfferFlow').props.accessibilityHint, 'Opens the full offer interview or its saved packet inside the app.');
});

test('only an explicit completed-PDF tap opens a PDF and rapid taps are coalesced', async () => {
  let calls = 0; let finish;
  const completion = new Promise(resolve => { finish = resolve; });
  const result = render({ review: { ...ready, detail: { ...ready.detail, completedPdfAvailable: true } }, onOpenCompletedPdf: async offer => { assert.equal(offer.id, 'offer'); calls++; await completion; } });
  assert.equal(calls, 0);
  const button = result.button('Open completed offer PDF');
  const first = button.props.onPress(); const second = button.props.onPress();
  assert.equal(calls, 1); finish(); await Promise.all([first, second]);
});

test('a confirmed copy is announced inside the native review', () => {
  const result = render({ review: { ...ready, offer: { ...ready.offer, justCopied: true } } });
  assert.match(result.text, /Copy created\./);
});

test('prepared unsigned copy is explicit, labelled without signatures and cannot trigger a send',async()=>{
 let unsigned=0,signed=0;const ui=render({review:{...ready,detail:{...ready.detail,unsignedPdfAvailable:true}},onOpenUnsignedPdf:async offer=>{assert.equal(offer.id,'offer');unsigned++;},onOpenCompletedPdf:async()=>signed++});
 assert.equal(unsigned,0);assert.match(ui.text,/Signatures are not included/);assert.equal(ui.button('Open completed offer PDF'),undefined);await ui.button('Open unsigned offer PDF').props.onPress();assert.equal(unsigned,1);assert.equal(signed,0);
});
test('provider refresh confirms signer progress then reloads the same native saved details',async()=>{
 const calls=[];const ui=render({review:{...ready,detail:{...ready.detail,signingStatusAvailable:true}},onRefreshStatus:async offer=>{assert.equal(offer.id,'offer');calls.push('status');return {status:'Partially Signed',signerProgress:{completed:1,total:2}};},onRetry:async()=>calls.push('details')});await ui.button('Refresh signing status').props.onPress();ui.render();assert.deepEqual(calls,['status','details']);assert.match(ui.text,/1 of 2 signers complete/);
});
test('one action lock prevents status/unsigned/continue overlap and blocks Back until its result',async()=>{
 let release,refreshes=0,continued=0,closed=0;const gate=new Promise(r=>release=r),ui=render({review:{...ready,detail:{...ready.detail,unsignedPdfAvailable:true,signingStatusAvailable:true}},onOpenUnsignedPdf:()=>gate,onRefreshStatus:async()=>refreshes++,onContinue:async()=>continued++,onBack:()=>closed++});
 const pending=ui.button('Open unsigned offer PDF').props.onPress();await ui.button('Refresh signing status').props.onPress();await ui.button('Continue this offer in HomeOfferFlow').props.onPress();ui.button('Back to your offers').props.onPress();assert.equal(refreshes,0);assert.equal(continued,0);assert.equal(closed,0);ui.render();assert.equal(ui.button('Refresh signing status').props.disabled,true);release();await pending;ui.render();assert.equal(ui.button('Refresh signing status').props.disabled,false);
});
test('closing or changing offer identity suppresses late status messages and detail reloads',async()=>{
 for(const replace of [false,true]){let release,reloads=0;const gate=new Promise(r=>release=r),ui=render({review:{...ready,detail:{...ready.detail,signingStatusAvailable:true}},onRefreshStatus:()=>gate,onRetry:async()=>reloads++});const pending=ui.button('Refresh signing status').props.onPress();if(replace)ui.render({...ui.props,review:{...ready,offer:{id:'other'}}});else ui.unmount();const updates=ui.stateChanges.length;release({status:'Buyer Signatures Complete'});await pending;assert.equal(reloads,0);assert.equal(ui.stateChanges.length,updates);}
});
test('provider and PDF errors stay actionable without displaying raw service diagnostics',async()=>{
 const ui=render({review:{...ready,detail:{...ready.detail,signingStatusAvailable:true,unsignedPdfAvailable:true}},onRefreshStatus:async()=>{throw Error('private-key');},onOpenUnsignedPdf:async()=>{throw Error('private-path');}});await ui.button('Refresh signing status').props.onPress();ui.render();assert.match(ui.text,/could not be confirmed/);assert.doesNotMatch(ui.text,/private-key/);await ui.button('Open unsigned offer PDF').props.onPress();ui.render();assert.match(ui.text,/PDF could not be opened/);assert.doesNotMatch(ui.text,/private-path/);
});

test('Premier panel is native and keyed to prepared/completed offers, never an unsaved draft',()=>{
 const draft=render({review:ready});assert.equal(draft.nodes.find(n=>n.type==='CompletionPartnerPanel'),undefined);
 for(const detail of [{unsignedPdfAvailable:true},{completedPdfAvailable:true}]){const ui=render({review:{...ready,detail:{...ready.detail,...detail}}});const panel=ui.nodes.find(n=>n.type==='CompletionPartnerPanel');assert.equal(panel.props.contextKey,'offer');assert.equal(panel.key,'offer');assert.equal(panel.props.disabled,false);}
});

test('unsigned and completed print/share require explicit copy-specific taps and never refresh signing',async()=>{
 const calls=[];const ui=render({review:{...ready,detail:{...ready.detail,unsignedPdfAvailable:true,completedPdfAvailable:true}},onOpenCompletedPdf:async(...args)=>calls.push(['signed',...args]),onOpenUnsignedPdf:async(...args)=>calls.push(['unsigned',...args]),onRefreshStatus:async()=>calls.push(['status'])});assert.equal(calls.length,0);
 for(const [copy,kind] of [['unsigned','unsigned'],['completed','signed']])for(const action of ['Print','Share']){
  const button=ui.button(`${action} ${copy} offer PDF`);assert.match(button.props.accessibilityHint,/device (print|share) dialog/);await button.props.onPress();ui.render();assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))),[kind,ready.offer,{action:action.toLowerCase()}]);
 }assert.equal(calls.length,4);assert.match(ui.text,/Confirm any save or delivery/);assert.doesNotMatch(ui.text,/successfully printed|successfully sent/i);
});
test('output buttons are absent before preparation and share the existing action/Back lock',async()=>{
 const draft=render({review:ready});assert.equal(draft.button('Print unsigned offer PDF'),undefined);assert.equal(draft.button('Share completed offer PDF'),undefined);
 let release,opens=0,backs=0;const gate=new Promise(r=>release=r),ui=render({review:{...ready,detail:{...ready.detail,unsignedPdfAvailable:true}},onOpenUnsignedPdf:async()=>{opens++;await gate;},onBack:()=>backs++});const pending=ui.button('Print unsigned offer PDF').props.onPress();await ui.button('Share unsigned offer PDF').props.onPress();ui.button('Back to your offers').props.onPress();assert.equal(opens,1);assert.equal(backs,0);ui.render();assert.equal(ui.button('Share unsigned offer PDF').props.disabled,true);release();await pending;
});
test('cancelled print and unavailable share remain retryable without raw device diagnostics',async()=>{
 const ui=render({review:{...ready,detail:{...ready.detail,unsignedPdfAvailable:true}},onOpenUnsignedPdf:async()=>{throw Error('PRIVATE_FILE');}});await ui.button('Print unsigned offer PDF').props.onPress();ui.render();assert.match(ui.text,/cancelled or unavailable/);assert.doesNotMatch(ui.text,/PRIVATE_FILE/);await ui.button('Share unsigned offer PDF').props.onPress();ui.render();assert.match(ui.text,/Sharing options could not be opened/);assert.doesNotMatch(ui.text,/PRIVATE_FILE/);
});

test('copied-offer recovery acknowledgement requires the loaded matching heading to lay out',async()=>{
 const copied={...ready,offer:{id:'copy',copiedFromOfferId:'source',justCopied:true},detail:{...ready.detail,id:'copy'}};const seen=[];
 const ui=render({review:copied,onCopiedOfferVisible:offer=>seen.push(offer)});
 assert.equal(seen.length,0);
 const heading=ui.nodes.find(node=>node.type==='Text'&&node.props.children===ready.detail.address);
 heading.props.onLayout();await new Promise(r=>setImmediate(r));assert.deepEqual(seen,[copied.offer]);
 ui.unmount();heading.props.onLayout();await new Promise(r=>setImmediate(r));assert.equal(seen.length,1);
});

test('ordinary, mismatched, loading or failed details cannot acknowledge a copied draft',async()=>{
 for(const review of [ready,{...ready,offer:{id:'copy',justCopied:true},detail:{...ready.detail,id:'another'}},{status:'loading',offer:{id:'copy',justCopied:true}},{status:'error',offer:{id:'copy',justCopied:true},error:'Unavailable'}]){
  let seen=0;const ui=render({review,onCopiedOfferVisible:()=>seen++});
  for(const node of ui.nodes)if(node.props.onLayout)node.props.onLayout();await new Promise(r=>setImmediate(r));assert.equal(seen,0);ui.unmount();
 }
});
