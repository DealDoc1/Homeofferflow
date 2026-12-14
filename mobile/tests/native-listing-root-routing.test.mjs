import test from 'node:test';
import {STANDALONE_FORM_CODES} from '../src/api/standalone-form-drafts.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createAccountRequestGate} from '../src/data/account-request-gate.mjs';
import {listingSaveFixture,owner} from './helpers/listing-save-fixture.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {createListingWorkspace} from '../src/listing/listing-workspace.mjs';
const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
const source=app.slice(app.indexOf('  const openNativeListing=useCallback'),app.indexOf('  const openGuidedForms = useCallback'))+'\nopenNativeListing;';
function fixture(){
 const f=listingSaveFixture(),gate=createAccountRequestGate();gate.setUser(owner);const sessions=[],alerts=[],ref={current:null},lock={current:false},cleanup={current:Promise.resolve(true)};
 const context={useCallback:fn=>fn,session:{user:{id:owner}},requestGateRef:{current:gate},nativeFlowRef:ref,nativeFlowOpenLockRef:lock,nativeOfferCacheCleanupRef:cleanup,iabsPickerCacheCleanupRef:{current:Promise.resolve(true)},nativeListingRuntime:{createSession:options=>{const flow=f.runtime.createSession(options);sessions.push(flow);return flow;}},setNativeFlow:value=>context.rendered=value,Alert:{alert:(...args)=>alerts.push(args)}};
 return {...f,open:vm.runInNewContext(source,context),context,gate,sessions,alerts,ref,lock,cleanup};
}
test('actual root opens a native listing library under a fixed account epoch and makes no API/provider request on navigation',async()=>{
 const f=fixture();assert.equal(await f.open(),true);assert.equal(f.ref.current.kind,'listing');assert.equal(f.ref.current.flow.userId,owner);assert.equal(f.context.rendered,f.ref.current);assert.equal(f.sessions.length,1);assert.equal(f.requests.length,0);assert.equal(f.ids(),0);
 const ui=representationWorkspaceHost({session:f.ref.current.flow,onClose(){},preview:async()=>({opened:true})},{factory:createListingWorkspace});await ui.flush();assert.ok(ui.button('Choose TXR-1101'));assert.ok(ui.button('Choose TXR-1102'));assert.equal(f.requests.some(r=>r.init.method==='POST'),false);
 f.gate.setUser(null);f.gate.setUser(owner);assert.equal(f.sessions[0].isCurrent(),false);ui.render();assert.equal(ui.nodes.length,0);
});
test('shared root lock rejects double taps and competing offer/representation entry while private cleanup is pending',async()=>{
 const f=fixture();let release;f.cleanup.current=new Promise(resolve=>release=resolve);const work=f.open();assert.equal(await f.open(),false);assert.equal(f.sessions.length,0);release(true);assert.equal(await work,true);assert.equal(f.sessions.length,1);assert.equal(f.lock.current,false);assert.equal(await f.open(),false);
 for(const kind of ['representation','offer']){const g=fixture();g.ref.current={kind,flow:{}};assert.equal(await g.open(),false);assert.equal(g.sessions.length,0);}
});
test('failed private cleanup, invalid ID and sign-out/relogin cannot expose an old listing session',async()=>{
 const f=fixture();f.cleanup.current=Promise.resolve(false);assert.equal(await f.open(),false);assert.equal(f.sessions.length,0);assert.equal(f.alerts.length,1);
 const invalid=fixture();assert.equal(await invalid.open('invalid'),false);assert.equal(invalid.sessions.length,0);assert.equal(invalid.requests.length,0);
 const g=fixture();let release;g.cleanup.current=new Promise(resolve=>release=resolve);const work=g.open();g.gate.setUser(null);g.gate.setUser(owner);release(true);assert.equal(await work,false);assert.equal(g.sessions.length,0);assert.equal(g.alerts.length,0);
});
test('saved listing UUID opens its existing PDF workspace without creating or sending a second agreement',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){const f=fixture(),first=f.session(),model=await f.interview(first,code),saved=await first.save(model.collect());first.dispose();const prior=f.requests.length;assert.equal(await f.open(saved.agreement.id),true);assert.equal(f.requests.length,prior);
  const ui=representationWorkspaceHost({session:f.ref.current.flow,initialAgreementId:f.ref.current.initialAgreementId,onClose(){},preview:async()=>({opened:true})},{factory:createListingWorkspace});await ui.flush();const review=ui.nodes.find(n=>n.type==='DocumentReviewScreen');assert.ok(review);assert.equal(await review.props.review.load(),true);assert.equal(review.props.review.getSnapshot().agreement.formCode,code);assert.equal(typeof review.props.onEdit,'function');assert.equal(f.requests.filter(r=>r.body?.action==='create_native_listing_draft').length,1);assert.equal(f.ids(),1);
 }
});
test('actual saved-form router dispatches by family and rejects unsupported forms',async()=>{
 const routes=[];const source=app.slice(app.indexOf('  const reviewPreparedAgreement=useCallback'),app.indexOf('  const loadPreparedDocuments = useCallback'))+'\n({reviewPreparedAgreement,openListingTools});';
 const actions=vm.runInNewContext(source,{useCallback:fn=>fn,STANDALONE_FORM_CODES,openNativeAmendment:async id=>{routes.push(['amendment',id]);return true;},openNativeConsumer:async id=>{routes.push(['consumer',id]);return true;},openNativeRepresentation:async id=>{routes.push(['representation',id]);return true;},openNativeListing:async id=>{routes.push(['listing',id]);return true;}});
 assert.equal(await actions.reviewPreparedAgreement({formCode:'TREC-39-11',id:'amendment-id'}),true);assert.deepEqual(routes.pop(),['amendment','amendment-id']);
 for(const formCode of ['TXR-1101','TXR-1102','TXR-1507','TXR-1501'])assert.equal(await actions.reviewPreparedAgreement({formCode,id:formCode}),true);
 assert.deepEqual(routes,[['listing','TXR-1101'],['listing','TXR-1102'],['representation','TXR-1507'],['representation','TXR-1501']]);for(const formCode of STANDALONE_FORM_CODES){assert.equal(await actions.reviewPreparedAgreement({formCode,id:formCode}),true);assert.deepEqual(routes.at(-1),['consumer',formCode]);}assert.equal(await actions.reviewPreparedAgreement({formCode:'UNSUPPORTED'}),false);assert.equal(await actions.openListingTools(),true);assert.deepEqual(routes.at(-1),['listing',undefined]);
 assert.doesNotMatch(app,/openListingToolsInWebWorkspace|chooseListingTools|listingChoiceOpenRef/);assert.match(app,/nativeFlow\.kind === 'listing'[\s\S]*?<NativeListingWorkspace/);
});
test('dashboard listing action is single-flight and restores busy state on failure',async()=>{
 const source=app.slice(app.indexOf('  const openListingTools = ()'),app.indexOf('  const openPreparedDocuments ='))+'\nopenListingTools;';
 const {runSingleFlightAction}=await import('../src/data/single-flight-action.mjs');let release,calls=0;const states=[],lock={current:false};const open=vm.runInNewContext(source,{runSingleFlightAction,documentWorkflowOpenLockRef:lock,setOpeningDocumentWorkflow:v=>states.push(v),onOpenListingTools:()=>{calls++;return new Promise((_,reject)=>release=reject);}});const first=open();await Promise.resolve();const second=open();assert.equal(calls,1);release(Error('fictional'));await assert.rejects(first);await second;assert.deepEqual(states,['listing','']);assert.equal(lock.current,false);
});
