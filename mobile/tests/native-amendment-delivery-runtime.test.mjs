import test from 'node:test';import assert from 'node:assert/strict';
import {amendmentDeliveryFixture,actualAmendmentDelivery as evidence} from './helpers/amendment-delivery-fixture.mjs';
import {amendmentSessionFixture} from './helpers/amendment-session-fixture.mjs';
import {createNativeAmendmentRuntime} from '../src/amendment/native-amendment-runtime.mjs';
import {createNativeConsumerRuntime} from '../src/consumer/native-consumer-runtime.mjs';
import {createAmendmentDeliveryScreen} from '../src/amendment/amendment-delivery-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(overrides={}){
 const f=amendmentDeliveryFixture(),storage=amendmentSessionFixture(),previewed=[];
 const config={...storage.config,client:f.client,apiOptions:f.options,...overrides};const runtime=()=>createNativeAmendmentRuntime(config);
 const session=()=>runtime().createSession({userId:evidence.userId,isCurrent:()=>f.state.current});
 const preview=async input=>{previewed.push(input);return input.action==='preview'?{opened:true}:{dialogOpened:true};};
 const model=s=>s.createDeliveryReview({agreementId:evidence.agreement.id},preview);
 const ready=async review=>{await review.load();evidence.review.recipients.forEach((r,i)=>review.setClientEmail(i,r.email));assert.equal(await review.prepare(),true);assert.equal(await review.open(),true);review.setConfirmed(true);};
 return{...f,storage,config,runtime,session,preview,model,ready,previewed};
}
test('actual native amendment session sends once only after current PDF preview and confirmation, then clears UUID-only recovery',async()=>{
 const f=fixture(),s=f.session(),review=f.model(s);await f.ready(review);const first=review.send(),second=review.send();await Promise.all([first,second]);assert.equal(review.getSnapshot().phase,'sent');assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,1);assert.equal(f.storage.values.size,0);assert.ok(f.previewed.every(p=>p.bytes.every(v=>v===0)));
 const writes=f.storage.storageCalls.filter(c=>c.kind==='set'&&c.options.keychainService==='homeofferflow.amendment-delivery-requests');assert.equal(writes.length,1);assert.equal(writes[0].value,evidence.agreement.id);assert.equal(writes[0].options.keychainAccessible,'device-only');assert.doesNotMatch(JSON.stringify(writes),/example.test|Élodie|file_base64|Bearer/);s.dispose();
});
test('lost reply survives runtime reconstruction and status reconciliation clears the same reference without another send',async()=>{
 const f=fixture(),s=f.session(),review=f.model(s);f.state.lostSend=true;await f.ready(review);assert.equal(await review.send(),false);assert.equal(review.getSnapshot().phase,'uncertain');assert.equal(f.storage.values.size,1);s.dispose();
 const next=f.session(),resumed=f.model(next);await resumed.load();assert.equal(resumed.getSnapshot().phase,'uncertain');assert.equal(await resumed.checkStatus(),true);assert.equal(resumed.getSnapshot().phase,'sent');assert.equal(f.storage.values.size,0);assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,1);next.dispose();
});
test('tracked unsent provider draft is reviewed read-only, then explicitly recovered through one same-ID request',async()=>{
 const f=fixture();f.state.saved=structuredClone(evidence.tracked);const s=f.session(),review=f.model(s);await review.load();assert.equal(review.getSnapshot().phase,'tracked');assert.equal(await review.prepareRecovery(),true);assert.equal(review.getSnapshot().recovering,true);assert.equal(review.setClientEmail(0,'changed@example.test'),false);assert.equal(review.editContacts(),false);assert.equal(await review.open(),true);review.setConfirmed(true);assert.equal(await review.send(),true);assert.equal(review.getSnapshot().phase,'sent');assert.equal(f.calls.filter(c=>c.body?.action==='recover_native_amendment_for_signature').length,1);assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,0);assert.equal(f.storage.values.size,0);s.dispose();
});
test('reserved creation with unknown provider ID holds the saved record without recipients, new send or reference reset',async()=>{
 const f=fixture();f.state.saved={...structuredClone(evidence.agreement),deliveryReserved:true,canEdit:false};const s=f.session(),review=f.model(s);assert.equal(await review.load(),true);assert.equal(review.getSnapshot().phase,'uncertain');assert.equal(await review.checkStatus(),true);assert.equal(review.getSnapshot().phase,'uncertain');assert.equal(review.setConfirmed(true),false);assert.equal(await review.send(),false);assert.equal(f.calls.some(c=>c.body?.action==='review_native_amendment_signing'),false);assert.equal(f.calls.some(c=>/for_signature$/.test(c.body?.action||'')),false);s.dispose();
});
test('failed or stalled device storage prevents dispatch and holds the shared lane across runtime wrappers',async()=>{
 const f=fixture({deliveryTimeoutMs:10}),s=f.session(),review=f.model(s);await f.ready(review);let release;const gate=new Promise(resolve=>release=resolve),write=f.config.secureStore.setItemAsync;f.config.secureStore.setItemAsync=async(...args)=>{await gate;return write(...args);};
 const work=review.send();await work;assert.equal(review.getSnapshot().phase,'uncertain');assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,0);
 const other=f.session(),next=f.model(other);assert.equal(await next.load(),false);assert.equal(next.getSnapshot().phase,'error');release();await tick();await tick();assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,0);assert.equal(f.storage.values.size,1);s.dispose();other.dispose();
});
test('wrong recovery reference, ordinary sessions and replacement accounts cannot expose amendment delivery authority',async()=>{
 const f=fixture(),s=f.session();assert.throws(()=>s.createDeliveryReview({agreementId:evidence.agreement.id,requestId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'},f.preview));const ordinary=createNativeConsumerRuntime(f.config).createSession({userId:evidence.userId,isCurrent:()=>true});assert.equal(ordinary.createDeliveryReview,undefined);ordinary.dispose();const review=f.model(s);await review.load();f.state.current=false;assert.equal(review.getSnapshot().agreement,null);assert.deepEqual(review.getSnapshot().clientEmails,[]);assert.equal(await review.send(),false);s.dispose();
});
test('native send screen uses all Buyer/Seller controls, no professional signer, explicit preview/confirmation and safe status recovery',async()=>{
 const f=fixture(),s=f.session(),review=f.model(s),ui=listingInterviewHost({review,onBack(){}},{factory:createAmendmentDeliveryScreen});await ui.flush();assert.ok(ui.input(`Seller 2 signing email — ${evidence.agreement.clientNames[3]}`));assert.doesNotMatch(ui.text,/Associate signer|Broker signer/);evidence.review.recipients.forEach((r,i)=>review.setClientEmail(i,r.email));ui.render();await ui.button('Prepare packet for review').props.onPress();ui.render();assert.match(ui.text,/broker’s final acceptance area remains blank/);assert.equal(ui.button('Send to all signers').props.disabled,true);assert.ok(ui.button('Share unsigned packet'));await ui.button('Open signing PDF').props.onPress();ui.render();ui.nodes.find(n=>n.props.accessibilityRole==='checkbox').props.onPress();ui.render();assert.equal(ui.button('Send to all signers').props.disabled,false);await ui.button('Send to all signers').props.onPress();ui.render();assert.match(ui.text,/signing request is confirmed/);assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,1);ui.unmount();s.dispose();
});
test('confirmed status retains a failed device-reference cleanup for explicit status retry',async()=>{
 const f=fixture(),s=f.session(),review=f.model(s);await f.ready(review);const remove=f.config.secureStore.deleteItemAsync;let count=0;f.config.secureStore.deleteItemAsync=async(...args)=>{if(++count===1)throw Error('fictional device busy');return remove(...args);};await review.send();assert.equal(review.getSnapshot().phase,'sent');assert.equal(f.storage.values.size,1);assert.match(review.getSnapshot().error,/recovery reference/);await review.checkStatus();assert.equal(f.storage.values.size,0);assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,1);s.dispose();
});
test('completed status opens only the same signed PDF through the native viewer and clears the pending delivery reference',async()=>{
 const f=fixture(),s=f.session(),review=f.model(s);f.state.lostSend=true;await f.ready(review);await review.send();f.state.saved={...f.state.saved,status:'signed',signingStatus:'completed',canEdit:false};f.state.providerState='Buyer Signatures Complete';assert.equal(await review.checkStatus(),true);assert.equal(review.getSnapshot().phase,'completed');assert.equal(f.storage.values.size,0);
 const original=f.options.fetchImpl;f.options.fetchImpl=async(url,init)=>{const body=init.body?JSON.parse(init.body):null;if(new URL(url).pathname==='/api/signwell-status'&&body?.action==='download_completed_pdf')return new Response(Buffer.from(evidence.pdf,'base64'),{headers:{'Content-Type':'application/pdf'}});return original(url,init);};
 assert.equal(await review.openCompleted('preview'),true);assert.ok(f.previewed.at(-1).bytes.every(v=>v===0));s.dispose();
});
