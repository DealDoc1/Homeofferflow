import test from 'node:test';
import {STANDALONE_FORM_CODES} from '../src/api/standalone-form-drafts.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createAccountRequestGate} from '../src/data/account-request-gate.mjs';
const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
const source=app.slice(app.indexOf('  const openNativeRepresentation=useCallback'),app.indexOf('  const openGuidedForms = useCallback'))+'\nopenNativeRepresentation;';
function fixture(){
 const gate=createAccountRequestGate();gate.setUser('owner');
 const contexts=[],alerts=[],ref={current:null},lock={current:false},cleanup={current:Promise.resolve(true)};
 const context={useCallback:fn=>fn,session:{user:{id:'owner'}},requestGateRef:{current:gate},nativeFlowRef:ref,nativeFlowOpenLockRef:lock,nativeOfferCacheCleanupRef:cleanup,iabsPickerCacheCleanupRef:{current:Promise.resolve(true)},nativeRepresentation:{runtime:{createSession:options=>{const flow={...options,dispose(){}};contexts.push(flow);return flow;}}},setNativeFlow:value=>{context.rendered=value;},Alert:{alert:(...args)=>alerts.push(args)}};
 return {open:vm.runInNewContext(source,context),context,gate,contexts,alerts,ref,lock,cleanup};
}
test('actual root opens only an account-bound representation session, without saving or sending',async()=>{
 const f=fixture();assert.equal(await f.open(),true);assert.equal(f.contexts.length,1);
 assert.equal(f.ref.current.kind,'representation');assert.equal(f.ref.current.flow.userId,'owner');
 assert.equal(f.context.rendered,f.ref.current);assert.equal(f.contexts[0].isCurrent(),true);
 f.gate.setUser(null);f.gate.setUser('owner');assert.equal(f.contexts[0].isCurrent(),false);
});
test('same root lock prevents both double-tap and competing offer entry while cleanup is pending',async()=>{
 const f=fixture();let release;f.cleanup.current=new Promise(resolve=>{release=resolve;});
 const first=f.open();assert.equal(f.lock.current,true);assert.equal(await f.open(),false);assert.equal(f.contexts.length,0);
 release(true);assert.equal(await first,true);assert.equal(f.lock.current,false);assert.equal(await f.open(),false);assert.equal(f.contexts.length,1);
 const g=fixture();g.ref.current={kind:'offer',flow:{}};assert.equal(await g.open(),false);assert.equal(g.contexts.length,0);
});
test('failed cleanup and sign-out/relogin during cleanup never expose a stale route',async()=>{
 const f=fixture();f.cleanup.current=Promise.resolve(false);assert.equal(await f.open(),false);assert.equal(f.contexts.length,0);assert.equal(f.alerts.length,1);
 const g=fixture();let release;g.cleanup.current=new Promise(resolve=>{release=resolve;});const work=g.open();
 g.gate.setUser(null);g.gate.setUser('owner');release(true);assert.equal(await work,false);assert.equal(g.contexts.length,0);assert.equal(g.alerts.length,0);assert.equal(g.lock.current,false);
});
test('native route closes through immediate disposal and serialized private PDF cleanup',async()=>{
 const f=fixture();await f.open();let disposed=0,cleared=0;f.ref.current.flow.dispose=()=>disposed++;
 f.context.nativeOfferRuntime={clearDocumentCaches:async()=>{cleared++;return true;}};f.context.clearNativeDocumentCaches=()=>f.context.nativeOfferRuntime.clearDocumentCaches();
 f.context.setRefreshVersion=()=>{};
 const code=app.slice(app.indexOf('  const closeNativeOffer=useCallback'),app.indexOf('  useEffect(()=>{\n    iabsPickerCacheCleanupRef.current'))+'\ncloseNativeOffer;';
 vm.runInNewContext(code,f.context)();assert.equal(disposed,1);assert.equal(f.ref.current,null);assert.equal(f.context.rendered,null);assert.equal(await f.cleanup.current,true);assert.equal(cleared,1);
});
test('actual representation entry stays native for both buyer and tenant without invoking browser helpers',async()=>{
 const f=fixture();let opens=0;
 const context={...f.context,STANDALONE_FORM_CODES,openNativeAmendment:()=>{throw Error('Wrong family route');},openNativeConsumer:()=>{throw Error('Wrong family route');},openNativeListing:()=>{throw Error('Wrong family route');},openNativeRepresentation:async()=>{opens++;return true;}};
 const code=app.slice(app.indexOf('  const openRepresentation = useCallback'),app.indexOf('  const openListingTools = useCallback'))+'\nopenRepresentation;';const open=vm.runInNewContext(code,context);
 assert.equal(await open(),true);assert.equal(await open('buyer'),true);assert.equal(await open('tenant'),true);assert.equal(opens,3);
 assert.match(app,/nativeFlow\.kind === 'representation'[\s\S]*?<NativeRepresentationWorkspace/);
 assert.match(app,/preview=\{options=>nativeOfferPacketPreview\.open\(options\)\}/);
 assert.doesNotMatch(app,/openRepresentationPackageInWebWorkspace|Buyer or seller/);
});
test('actual dashboard entry is single-flight and releases the busy state after rejection',async()=>{
 const source=app.slice(app.indexOf('  const openRepresentation = () =>'),app.indexOf('  const openListingTools = ()'))+'\nopenRepresentation;';
 const {runSingleFlightAction}=await import('../src/data/single-flight-action.mjs');
 let release,calls=0;const states=[];
 const context={runSingleFlightAction,documentWorkflowOpenLockRef:{current:false},setOpeningDocumentWorkflow:value=>states.push(value),onOpenRepresentation:()=>{calls++;return new Promise((_,reject)=>{release=reject;});}};
 const open=vm.runInNewContext(source,context);const first=open();await Promise.resolve();const second=open();assert.equal(calls,1);release(Error('fixture unavailable'));await assert.rejects(first);await second;assert.deepEqual(states,['representation','']);assert.equal(context.documentWorkflowOpenLockRef.current,false);
});

test('root accepts a saved UUID but invalid IDs do not create a session or change the route',async()=>{
 const f=fixture();const id='22222222-2222-4222-8222-222222222222';assert.equal(await f.open(id),true);assert.equal(f.ref.current.initialAgreementId,id);
 const g=fixture();assert.equal(await g.open('invalid'),false);assert.equal(g.contexts.length,0);assert.equal(g.ref.current,null);
});
test('saved-form navigation keeps PDF/review single-flight and handles declined entry visibly',async()=>{
 const source=app.slice(app.indexOf('  const reviewAgreement = async document =>'),app.indexOf('  const remote=historySearch'))+'\nreviewAgreement;';
 let release,calls=0;const messages=[];const context={pdfLockRef:{current:false},aliveRef:{current:true},setOpeningId(){},setPdfMessage(){},setPdfError:value=>messages.push(value),onReviewAgreement:()=>{calls++;return new Promise(resolve=>{release=resolve;});}};
 const open=vm.runInNewContext(source,context);const first=open({id:'saved'});await open({id:'saved'});assert.equal(calls,1);release(false);await first;assert.match(messages.at(-1),/could not be opened/);assert.equal(context.pdfLockRef.current,false);
 assert.match(app,/onReviewAgreement=\{onReviewPreparedAgreement\}/);assert.match(app,/initialAgreementId=\{nativeFlow.initialAgreementId\}/);assert.match(app,/onReviewPreparedAgreement=\{reviewPreparedAgreement\}/);
});
