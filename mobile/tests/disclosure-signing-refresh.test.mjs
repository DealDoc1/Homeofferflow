import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshDisclosureSigningStatus} from '../src/api/disclosure-drafts.mjs';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureWorkspaceScreen} from '../src/disclosure/disclosure-workspace-screen.mjs';
import {disclosureRuntimeFixture,owner,id} from './helpers/disclosure-runtime-fixture.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const documentId='77777777-7777-4777-8777-777777777777',stamp='2026-12-10T14:00:00Z';
const pdf=new TextEncoder().encode('%PDF-1.7\nfictional completed disclosure\n%%EOF');
async function fixture(initial='sent'){
 const outputs=[],f=disclosureRuntimeFixture({pdfPreview:{async open(input){outputs.push({...input,copy:new Uint8Array(input.bytes)});return{opened:true};}}});
 const seed=await f.open();await seed.s.save(seed.model.collect());seed.s.dispose();Object.assign(f.records.get(id),{status:initial,editable:false});
 const original=f.config.apiOptions.fetchImpl,calls=[],flags={status:'Buyer Signatures Complete',lost:false};
 f.config.apiOptions.fetchImpl=async(url,init)=>{
  const body=init.body?JSON.parse(init.body):null;if(new URL(url).pathname!=='/api/signwell-status')return original(url,init);
  calls.push(body);assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
  if(body.action==='download_completed_pdf')return new Response(new Uint8Array(pdf),{headers:{'content-type':'application/pdf','content-length':String(pdf.length)}});
  assert.deepEqual(body,{sellerDisclosureId:id,action:'refresh_status'});if(flags.wait)await flags.wait;
  const record=f.records.get(id);record.status=flags.status==='Draft - not sent'?'draft':flags.status==='Buyer Signatures Complete'?'signed':['Declined','Expired','Cancelled'].includes(flags.status)?'void':'sent';record.version=stamp;
  flags.changeRecord?.(record);if(flags.lost)throw Error('PRIVATE lost reply');
  const value={ok:true,sellerDisclosureId:id,offerId:null,agreementId:null,customDocumentPackageId:null,documentId,status:flags.status,
   updatedSellerDisclosure:{id,agent_user_id:owner,signwell_document_id:documentId,signwell_status:flags.status,status:record.status,updated_at:record.version},recipientStatuses:[]};
  flags.changeReply?.(value);return Response.json(value);
 };
 const model=createDisclosureWorkspace({runtime:f.runtime,userId:owner,isCurrent:()=>f.flags.current,isVisible:()=>true}),ui=listingInterviewHost({model,onClose(){}},{factory:createDisclosureWorkspaceScreen});await ui.flush();await ui.button('Open last saved disclosure').props.onPress();ui.render();return{...f,model,ui,refreshCalls:calls,refreshFlags:flags,outputs};
}
test('actual sent workspace refreshes the existing request then opens original completed PDF without sending again',async()=>{
 const f=await fixture();assert.equal(f.refreshCalls.length,0);assert.equal(f.ui.button('Open completed disclosure PDF'),undefined);
 await f.ui.button('Refresh disclosure signing status').props.onPress();f.ui.render();assert.match(f.ui.text,/All signatures complete/);assert.equal(f.model.getSnapshot().saved.status,'signed');assert.equal(f.ui.button('Edit disclosure answers'),undefined);
 await f.ui.button('Open completed disclosure PDF').props.onPress();f.ui.render();assert.deepEqual(f.outputs[0].copy,pdf);assert.equal(f.outputs[0].title,'Signed seller disclosure PDF');
 assert.deepEqual(f.refreshCalls,[{sellerDisclosureId:id,action:'refresh_status'},{sellerDisclosureId:id,action:'download_completed_pdf'}]);assert.equal(f.creates(),1);assert.equal(f.calls.some(b=>/send|attest/.test(b?.action||'')),false);f.ui.unmount();
});
test('pending, bounced and terminal declined states use seller-neutral copy and never unlock a completed PDF',async()=>{
 for(const [status,copy] of [['Viewed','Viewed by a signer'],['Partially Signed','Some signatures complete'],['Bounced','Email delivery bounced'],['Declined','Declined']]){
  const f=await fixture();f.refreshFlags.status=status;await f.ui.button('Refresh disclosure signing status').props.onPress();f.ui.render();assert.match(f.ui.text,new RegExp(copy));assert.doesNotMatch(f.ui.text,/Awaiting Buyer Signature/);assert.equal(f.ui.button('Open completed disclosure PDF'),undefined);assert.equal(f.refreshCalls.length,1);f.ui.unmount();
 }
});
test('lost response locks another refresh; read-only reopen recovers the same signed record without another provider action',async()=>{
 const f=await fixture();f.refreshFlags.lost=true;await f.ui.button('Refresh disclosure signing status').props.onPress();f.ui.render();assert.equal(f.refreshCalls.length,1);assert.equal(f.ui.button('Refresh disclosure signing status'),undefined);assert.match(f.ui.text,/Signing status could not be confirmed/);assert.doesNotMatch(f.ui.text,/PRIVATE|All signatures complete/);assert.equal(f.model.getSnapshot().saved.status,'sent');
 await f.ui.button('Reopen latest disclosure').props.onPress();f.ui.render();assert.equal(f.refreshCalls.length,1);assert.equal(f.model.getSnapshot().saved.status,'signed');assert.ok(f.ui.button('Open completed disclosure PDF'));assert.equal(f.creates(),1);f.ui.unmount();
});
test('foreign reply, wrong request ID, false completion and changed answers cannot become saved signing state',async()=>{
 for(const change of [v=>v.sellerDisclosureId=documentId,v=>v.updatedSellerDisclosure.agent_user_id=documentId,v=>v.updatedSellerDisclosure.signwell_document_id='different',v=>v.updatedSellerDisclosure.status='sent',v=>v.status='unknown']){
  const f=await fixture();f.refreshFlags.changeReply=change;await assert.rejects(refreshDisclosureSigningStatus(f.client,owner,f.model.getSnapshot().saved,f.config.apiOptions),{code:'disclosure_signing_unconfirmed'});assert.equal(f.refreshCalls.length,1);assert.equal(f.outputs.length,0);f.ui.unmount();
 }
 const f=await fixture();f.refreshFlags.changeRecord=record=>{record.intake.responseData.notes='Different saved facts';};await assert.rejects(refreshDisclosureSigningStatus(f.client,owner,f.model.getSnapshot().saved,f.config.apiOptions),{code:'disclosure_signing_unconfirmed'});assert.equal(f.outputs.length,0);f.ui.unmount();
});
test('stale opened version refuses provider refresh until the agent reopens the latest saved disclosure',async()=>{
 const f=await fixture();f.records.get(id).version=stamp;await f.ui.button('Refresh disclosure signing status').props.onPress();f.ui.render();assert.equal(f.refreshCalls.length,0);assert.ok(f.ui.button('Reopen latest disclosure'));assert.match(f.ui.text,/2 Fictional QA Road/);f.ui.unmount();
});
test('double taps and late account changes cannot issue a competing refresh or display another account result',async()=>{
 const f=await fixture();let release;f.refreshFlags.wait=new Promise(r=>release=r);const work=f.ui.button('Refresh disclosure signing status').props.onPress();await f.ui.flush();assert.equal(f.ui.button('Refresh disclosure signing status').props.disabled,true);await f.ui.button('Refresh disclosure signing status').props.onPress();assert.equal(f.refreshCalls.length,1);
 f.flags.current=false;release();await work;f.ui.render();assert.equal(f.ui.tree,null);assert.equal(f.refreshCalls.length,1);f.ui.unmount();
});
test('shared deadline bounds an uncertain provider request without an automatic retry',async()=>{
 const f=await fixture();f.refreshFlags.wait=new Promise(()=>{});await assert.rejects(refreshDisclosureSigningStatus(f.client,owner,f.model.getSnapshot().saved,{...f.config.apiOptions,timeoutMs:5}),{code:'disclosure_signing_unconfirmed'});assert.equal(f.refreshCalls.length,1);f.ui.unmount();
});

test('tracked private drafts can reconcile the same request to sent, completed or confirmed unsent without invitations',async()=>{
 for(const [status,savedStatus,copy] of [['Viewed','sent','Viewed by a signer'],['Buyer Signatures Complete','signed','All signatures complete'],['Draft - not sent','draft','Draft — not sent']]){
  const f=await fixture('draft');f.refreshFlags.status=status;
  assert.match(f.ui.text,/Delivery is not yet confirmed/);assert.ok(f.ui.button('Refresh disclosure signing status'));
  assert.equal(f.ui.button('Prepare disclosure for signature'),undefined);assert.equal(f.ui.button('Edit disclosure answers'),undefined);
  await f.ui.button('Refresh disclosure signing status').props.onPress();f.ui.render();
  assert.equal(f.model.getSnapshot().saved.status,savedStatus);assert.match(f.ui.text,new RegExp(copy));
  assert.equal(f.model.getSnapshot().saved.editable,false);assert.equal(f.refreshCalls.length,1);
  assert.equal(f.calls.some(b=>/send|attest/.test(b?.action||'')),false);assert.equal(f.creates(),1);f.ui.unmount();
 }
});
test('lost tracked-draft refresh recovers by owned read alone; unknown or editable results never unlock sending',async()=>{
 const f=await fixture('draft');f.refreshFlags.lost=true;
 await f.ui.button('Refresh disclosure signing status').props.onPress();f.ui.render();
 assert.equal(f.model.getSnapshot().saved.status,'draft');assert.equal(f.ui.button('Refresh disclosure signing status'),undefined);
 await f.ui.button('Reopen latest disclosure').props.onPress();f.ui.render();
 assert.equal(f.model.getSnapshot().saved.status,'signed');assert.equal(f.refreshCalls.length,1);f.ui.unmount();
 const g=await fixture('draft');g.refreshFlags.status='Draft - not sent';g.refreshFlags.changeRecord=r=>{r.editable=true;};
 await g.ui.button('Refresh disclosure signing status').props.onPress();g.ui.render();
 assert.equal(g.model.getSnapshot().saved.editable,false);assert.equal(g.ui.button('Prepare disclosure for signature'),undefined);
 assert.equal(g.refreshCalls.length,1);g.ui.unmount();
});
test('ordinary editable drafts and ready-for-review drafts cannot request a provider status refresh',async()=>{
 for(const change of [{editable:true},{status:'ready_for_review'}]){
  const f=await fixture('draft');const draft={...f.model.getSnapshot().saved,...change};
  await assert.rejects(refreshDisclosureSigningStatus(f.client,owner,draft,f.config.apiOptions),{code:'disclosure_signing_unconfirmed'});
  assert.equal(f.refreshCalls.length,0);f.ui.unmount();
 }
});
