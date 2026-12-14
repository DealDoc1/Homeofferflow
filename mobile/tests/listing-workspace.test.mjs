import test from 'node:test';
import assert from 'node:assert/strict';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
import {listingSaveFixture,listingValues,sourceId} from './helpers/listing-save-fixture.mjs';
import {createListingWorkspace} from '../src/listing/listing-workspace.mjs';
const render=props=>representationWorkspaceHost(props,{factory:createListingWorkspace});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const preview=async({action})=>action==='preview'?{opened:true}:{dialogOpened:true};
const creates=f=>f.requests.filter(r=>r.body?.action==='create_native_listing_draft');
async function savedFixture(code='TXR-1101'){
 const f=listingSaveFixture(),s=f.session(),model=await f.interview(s,code),saved=await s.save(model.collect());s.dispose();return {...f,saved};
}
test('workspace reads availability, names both listing types and checks recovery before opening an interview',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){
  const f=listingSaveFixture(),ui=render({session:f.session(),onClose(){},preview});assert.match(ui.text,/Listing agreement/);assert.equal(ui.button(`Choose ${code}`).props.disabled,true);await ui.flush();assert.match(ui.text,/sale listing/);assert.match(ui.text,/lease listing/);assert.equal(creates(f).length,0);
  await ui.button(`Choose ${code}`).props.onPress();ui.render();const props=ui.interview().props;assert.equal(props.model.formCode,code);assert.equal(props.sourceId,sourceId);assert.equal(typeof props.onPrepare,'function');assert.equal(typeof props.onPrepared,'function');assert.equal(props.onSave,undefined);assert.equal(props.onRefreshDocuments,undefined);assert.equal(creates(f).length,0);
 }
});
test('both real interviews save once, open native review and clear only after confirmed preview; next session creates a new request',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){
  const f=listingSaveFixture(),session=f.session();let closed=0;const ui=render({session,onClose:()=>closed++,preview});await ui.flush();await ui.button(`Choose ${code}`).props.onPress();ui.render();const props=ui.interview().props;
  for(const[key,value]of Object.entries(listingValues[code]))props.model.set(key,value);
  const interview=listingInterviewHost(props);for(let i=0;i<5;i++){interview.button('Continue').props.onPress();interview.render();}
  await interview.button('Prepare agreement').props.onPress();interview.render();assert.equal(creates(f).length,1);assert.equal(f.values.size,1);
  await interview.button('Review saved listing').props.onPress();ui.render();const screen=ui.nodes.find(n=>n.type==='DocumentReviewScreen');assert.ok(screen);assert.equal(typeof screen.props.onSend,'function');assert.equal(f.values.size,1);assert.equal(await screen.props.review.load(),true);
  assert.equal(await screen.props.review.open('print'),true);assert.equal(f.values.size,1);assert.equal(await screen.props.review.open('preview'),true);assert.equal(f.values.size,0);assert.equal(screen.props.review.getSnapshot().recoveryAcknowledged,true);
  screen.props.onBack();ui.render();assert.equal(ui.interview(),undefined);assert.ok(ui.button('Open saved agreement'));ui.button('Back to your workspace').props.onPress();assert.equal(closed,1);interview.unmount();
  const next=f.session(),model=await f.interview(next,code),saved=await next.save(model.collect());assert.notEqual(saved.agreement.id,[...f.rows.keys()][0]);assert.equal(f.rows.size,2);assert.equal(f.ids(),2);
 }
});
test('a restored session shows the existing agreement without constructing a duplicate; failed viewer retains its request',async()=>{
 const f=await savedFixture(),s=f.session(),ui=render({session:s,onClose(){},preview:async()=>{throw Error('PRIVATE');}});await ui.flush();await ui.button('Choose TXR-1101').props.onPress();ui.render();assert.equal(ui.interview(),undefined);assert.match(ui.text,/last save was recovered/);assert.equal(creates(f).length,1);
 await ui.button('Open saved agreement').props.onPress();await ui.flush();const review=ui.nodes.find(n=>n.type==='DocumentReviewScreen').props.review;await review.load();assert.equal(await review.open(),false);assert.equal(f.values.size,1);assert.equal(review.getSnapshot().recoveryAcknowledged,false);assert.doesNotMatch(review.getSnapshot().error,/PRIVATE/);
});
test('saved-ID entry is read only and failures offer Retry/Back without offering a new interview',async()=>{
 const f=await savedFixture('TXR-1102'),ui=render({session:f.session(),initialAgreementId:f.saved.agreement.id,onClose(){},preview});await ui.flush();assert.ok(ui.nodes.find(n=>n.type==='DocumentReviewScreen'));assert.equal(creates(f).length,1);assert.equal(f.values.size,1);
 const g=listingSaveFixture(),bad=render({session:g.session(),initialAgreementId:sourceId,onClose(){},preview});await bad.flush();assert.match(bad.text,/Nothing was sent or changed/);assert.ok(bad.button('Retry saved agreement'));assert.equal(bad.button('Choose TXR-1101'),undefined);assert.equal(creates(g).length,0);
});
test('unavailable sources still allow checking a retained save; old-server capability cannot start a new listing',async()=>{
 const f=await savedFixture();f.sources.length=0;const ui=render({session:f.session(),onClose(){},preview});await ui.flush();assert.equal(ui.button('Choose TXR-1101').props.disabled,true);await ui.button('Check last save for TXR-1101').props.onPress();ui.render();assert.ok(ui.button('Open saved agreement'));assert.equal(creates(f).length,1);
 const g=listingSaveFixture();g.flags.version=undefined;const old=render({session:g.session(),onClose(){},preview});await old.flush();assert.match(old.text,/not available in this app version/);assert.equal(old.button('Choose TXR-1101').props.disabled,true);assert.equal(creates(g).length,0);
});
test('workspace ignores late catalog work after close/account replacement and child discard is not prompted twice',async()=>{
 const f=listingSaveFixture();let closed=0;const s=f.session(),ui=render({session:s,onClose:()=>closed++,preview});await ui.flush();await ui.button('Choose TXR-1101').props.onPress();ui.render();ui.interview().props.model.set('seller_one','Abandoned');ui.interview().props.onClose();assert.equal(ui.alerts.length,0);assert.equal(closed,1);assert.equal(creates(f).length,0);
 let release;const pending=new Promise(resolve=>{release=resolve;});const a=listingSaveFixture(),b=listingSaveFixture(),session=a.session(),load=session.loadSources;
 const deferred={...session,loadSources:async()=>{await pending;return load();}};const other=render({session:deferred,onClose(){},preview});other.render({session:b.session()});await other.flush();release();await tick();await other.flush();assert.equal(other.interview(),undefined);assert.equal(creates(a).length,0);assert.equal(creates(b).length,0);
});
test('preview confirmation failure keeps recovery and can be retried without creation or sending',async()=>{
 const f=await savedFixture(),s=f.session(),result=await s.recover('TXR-1101'),review=s.createDocumentReview({agreementId:result.agreement.id,requestId:result.requestId},preview),remove=f.secureStore.deleteItemAsync;
 f.secureStore.deleteItemAsync=async()=>{throw Error('PRIVATE storage refusal');};await review.load();assert.equal(await review.open(),true);assert.equal(review.getSnapshot().viewed,true);assert.equal(review.getSnapshot().recoveryAcknowledged,false);assert.equal(f.values.size,1);
 f.secureStore.deleteItemAsync=remove;assert.equal(await review.acknowledgeRecovery(),true);assert.equal(f.values.size,0);assert.equal(creates(f).length,1);
});
test('version changes at acknowledgment and mismatched references cannot clear a request',async()=>{
 const f=await savedFixture(),s=f.session(),result=await s.recover('TXR-1101');assert.throws(()=>s.createDocumentReview({agreementId:sourceId,requestId:result.requestId},preview));
 let reads=0;const fetch=f.apiOptions.fetchImpl;
 const altered={...f.apiOptions,fetchImpl:async(...args)=>{const response=await fetch(...args);if(new URL(args[0]).searchParams.get('scope')==='native_listing_draft'&&++reads===4){const body=await response.json();body.agreement.version='2026-12-09T12:00:00Z';return new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});}return response;}};
 const {createNativeListingRuntime}=await import('../src/listing/native-listing-runtime.mjs');const runtime=createNativeListingRuntime({client:f.client,secureStore:f.secureStore,uuid:f.sdk,apiOptions:altered}),session=runtime.createSession({userId:s.userId,isCurrent:()=>true});
 const review=session.createDocumentReview({agreementId:result.agreement.id,requestId:result.requestId},preview);await review.load();assert.equal(await review.open(),true);assert.equal(review.getSnapshot().recoveryAcknowledged,false);assert.equal(f.values.size,1);assert.equal(f.storageCalls.some(c=>c.method==='remove'),false);
});
