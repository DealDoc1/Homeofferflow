import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createAmendmentEntry,loadAmendmentEntryAvailability} from '../src/amendment/amendment-entry.mjs';
import {loadNativeAmendmentAvailability} from '../src/api/amendment-delivery.mjs';
import {createAccountRequestGate} from '../src/data/account-request-gate.mjs';
import {amendmentSessionFixture,owner} from './helpers/amendment-session-fixture.mjs';
import {createAmendmentWorkspace} from '../src/amendment/amendment-workspace.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
const rootCode=app.slice(app.indexOf('  const openNativeAmendment=useCallback'),app.indexOf('  const openNativeDisclosures='))+'\nopenNativeAmendment;';
const pendingKey='homeofferflow.amendment-delivery-requests|hof.amendment-delivery.'+owner+'.TREC-39-11';
async function pendingFixture(){
 const f=amendmentSessionFixture(),first=await f.interview(),saved=await first.s.save(first.model.collect());first.s.dispose();f.values.set(pendingKey,saved.agreement.id);return{...f,saved};
}
test('entry requires all advertised versions and a catalog, with no signing write',async()=>{
 const f=amendmentSessionFixture();
 for(const value of [{nativeAmendmentDraftVersion:1,nativeAmendmentDeliveryVersion:1,nativeAmendmentRecoveryVersion:1,sources:[]},{nativeAmendmentDraftVersion:1,nativeAmendmentDeliveryVersion:1,sources:[]},{nativeAmendmentDraftVersion:2,nativeAmendmentDeliveryVersion:1,nativeAmendmentRecoveryVersion:1,sources:[]},{}]){
  const calls=[];const result=await loadNativeAmendmentAvailability(f.config.client,owner,{isCurrent:()=>true,fetchImpl:async(url,init)=>{calls.push({url,init});return Response.json(value);}});
  assert.equal(result.available,value.nativeAmendmentDraftVersion===1&&value.nativeAmendmentRecoveryVersion===1);assert.equal(calls.length,1);assert.equal(calls[0].init.method,'GET');
 }
});
test('new entry opens only after capability and does not create a draft or send',async()=>{
 const f=amendmentSessionFixture(),entry=await createAmendmentEntry({userId:owner,isCurrent:()=>true,runtime:f.createRuntime(),loadAvailability:async()=>({available:true})});
 assert.equal(entry.initialAgreementId,null);assert.equal(entry.pendingOnly,false);assert.equal(f.calls.length,0);assert.equal(f.values.size,0);entry.flow.dispose();
 await assert.rejects(createAmendmentEntry({userId:owner,isCurrent:()=>true,runtime:f.createRuntime(),loadAvailability:async()=>({available:false})}),{code:'amendment_server_version'});assert.equal(f.rows.size,0);
});
test('disabled creation retains exact owned pending status entry, never another history ID',async()=>{
 const f=await pendingFixture(),options={userId:owner,isCurrent:()=>f.flags.current,runtime:f.createRuntime(),loadAvailability:async()=>({available:false})};
 assert.deepEqual(await loadAmendmentEntryAvailability(options),{available:true,pendingOnly:true});
 const entry=await createAmendmentEntry(options);assert.equal(entry.initialAgreementId,f.saved.agreement.id);assert.equal(entry.pendingOnly,true);entry.flow.dispose();
 await assert.rejects(createAmendmentEntry({...options,initialAgreementId:'44444444-4444-4444-8444-444444444444'}),{code:'amendment_server_version'});
 assert.equal(f.values.get(pendingKey),f.saved.agreement.id);assert.equal(f.rows.size,1);
});
test('unknown pending read and account epoch changes fail closed without consuming reference',async()=>{
 const f=await pendingFixture(),gate=createAccountRequestGate();gate.setUser(owner);const account=gate.captureAccount(owner),options={userId:owner,isCurrent:()=>gate.isAccountCurrent(account),runtime:f.createRuntime(),loadAvailability:async()=>({available:false})};
 f.flags.failRead=true;await assert.rejects(createAmendmentEntry(options));assert.equal(f.values.get(pendingKey),f.saved.agreement.id);
 let release;const promise=createAmendmentEntry({...options,loadAvailability:()=>new Promise(r=>{release=r;})});gate.setUser(null);gate.setUser(owner);release({available:true});await assert.rejects(promise);assert.equal(f.rows.size,1);
});
test('fresh amendment workspace reopens device-held signing ID before loading a source or creating',async()=>{
 const f=await pendingFixture();f.calls.length=0;const session=f.session(),ui=representationWorkspaceHost({session,preview:async()=>({opened:true}),onClose(){}},{factory:createAmendmentWorkspace});for(let i=0;i<5;i++)await ui.flush();
 assert.ok(ui.nodes.find(x=>x.type==='DeliveryReviewScreen'));assert.equal(ui.interview(),undefined);assert.equal(f.calls.filter(x=>x.scope).length,0);assert.equal(f.rows.size,1);assert.equal(f.values.get(pendingKey),f.saved.agreement.id);ui.unmount();
});
test('unreadable pending UUID blocks source picker and replacement save; no reference lost',async()=>{
 const f=amendmentSessionFixture(),first=await f.interview();f.values.set(pendingKey,'44444444-4444-4444-8444-444444444444');
 await assert.rejects(first.s.save(first.model.collect()),/existing amendment/);assert.equal(f.rows.size,0);first.s.dispose();f.calls.length=0;
 const ui=representationWorkspaceHost({session:f.session(),preview:async()=>({opened:true}),onClose(){}},{factory:createAmendmentWorkspace});for(let i=0;i<4;i++)await ui.flush();
 assert.match(ui.text,/pending amendment signing request could not be checked/);assert.equal(f.calls.filter(x=>x.scope).length,0);assert.equal(f.values.size,1);ui.unmount();
});
test('fresh workspace without pending delivery loads sources and never automatically creates',async()=>{
 const f=amendmentSessionFixture(),ui=representationWorkspaceHost({session:f.session(),onClose(){}},{factory:createAmendmentWorkspace});for(let i=0;i<4;i++)await ui.flush();assert.ok(f.calls.some(x=>x.scope));assert.equal(f.rows.size,0);assert.equal(f.values.size,0);ui.unmount();
});
function rootFixture(){
 const f=amendmentSessionFixture(),gate=createAccountRequestGate();gate.setUser(owner);const alerts=[],ref={current:null},cleanup={current:Promise.resolve(true)};
 const context={useCallback:fn=>fn,session:{user:{id:owner}},requestGateRef:{current:gate},nativeFlowRef:ref,nativeFlowOpenLockRef:{current:false},nativeOfferCacheCleanupRef:cleanup,iabsPickerCacheCleanupRef:{current:Promise.resolve(true)},createAmendmentEntry,nativeAmendmentRuntime:f.createRuntime(),supabase:f.config.client,loadNativeAmendmentAvailability:async()=>({available:true}),setNativeFlow:value=>{context.rendered=value;},Alert:{alert:(...args)=>alerts.push(args)}};
 return{...f,gate,alerts,ref,cleanup,context,open:vm.runInNewContext(rootCode,context)};
}
test('actual App callback opens fixed-account native amendment/history and locks duplicate routes',async()=>{
 const f=rootFixture();assert.equal(await f.open(),true);assert.equal(f.ref.current.kind,'amendment');assert.equal(f.ref.current.initialAgreementId,null);assert.equal(await f.open(),false);assert.doesNotMatch(rootCode,/Linking|openExternal/);f.ref.current.flow.dispose();
 const g=rootFixture(),id='44444444-4444-4444-8444-444444444444';assert.equal(await g.open(id),true);assert.equal(g.ref.current.initialAgreementId,id);g.ref.current.flow.dispose();
 assert.match(app,/<nativeAmendment.Workspace/);assert.match(app,/document\?\.formCode==='TREC-39-11'\)return openNativeAmendment\(document.id\)/);
});
test('actual App callback suppresses stale account entries and failed private cleanup',async()=>{
 const f=rootFixture();let release;f.cleanup.current=new Promise(r=>{release=r;});const pending=f.open();assert.equal(await f.open(),false);f.gate.setUser(null);f.gate.setUser(owner);release(true);assert.equal(await pending,false);assert.equal(f.ref.current,null);assert.equal(f.alerts.length,0);
 const g=rootFixture();g.cleanup.current=Promise.resolve(false);assert.equal(await g.open(),false);assert.equal(g.ref.current,null);assert.equal(g.alerts.length,1);assert.equal(g.rows.size,0);
});
