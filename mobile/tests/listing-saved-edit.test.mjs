import test from 'node:test';
import assert from 'node:assert/strict';
import {listingSaveFixture,owner} from './helpers/listing-save-fixture.mjs';
import {updateListingDraft} from '../src/api/listing-drafts.mjs';
import {createSavedListingInterviewModel} from '../src/listing/listing-interview-model.mjs';
import {createListingWorkspace} from '../src/listing/listing-workspace.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {documentReviewHost} from './helpers/document-review-host.mjs';
import {representationDeliveryHost} from './helpers/representation-delivery-host.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const creates=f=>f.requests.filter(r=>r.body?.action==='create_native_listing_draft');
const edits=f=>f.requests.filter(r=>r.body?.action?.startsWith('update_txr_'));
async function fixture(code='TXR-1101'){
 const f=listingSaveFixture(),s=f.session(),model=await f.interview(s,code),saved=await s.save(model.collect());s.dispose();return {...f,saved,code};
}
const preview=async()=>({opened:true});
test('sale and lease saved terms prefill from canonical rules and update the same owned agreement without another creation nonce',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){
  const f=await fixture(code),s=f.session(),opened=await s.openEditAgreement(f.saved.agreement.id),model=opened.model;
  assert.equal(model.isDirty(),false);assert.deepEqual(model.collect().clientNames,f.saved.agreement.clientNames);
  model.set('listing_price',code==='TXR-1101'?'410000':'2700');if(code==='TXR-1101')model.set('foreign_person','no');
  const result=await s.save(model.collect());assert.equal(result.requestId,null);assert.equal(result.agreement.id,f.saved.agreement.id);assert.equal(result.agreement.creationFingerprint,f.saved.agreement.creationFingerprint);assert.notEqual(result.agreement.version,f.saved.agreement.version);assert.equal(creates(f).length,1);assert.equal(edits(f).length,1);assert.equal(f.ids(),1);assert.equal(f.rows.size,1);
  assert.deepEqual(Object.keys(edits(f)[0].body).sort(),['action','agreementId','updatedAt','formCode','formSourceId','clientNames','agreementData'].sort());
 }
});
test('owner-bound seller disclosure stays attached and cannot be replaced by an editable answer',async()=>{
 const f=await fixture(),id='77777777-7777-4777-8777-777777777777';f.rows.get(f.saved.agreement.id).answers.disclosure_draft_id=id;
 const s=f.session(),opened=await s.openEditAgreement(f.saved.agreement.id),result=await s.save(opened.model.collect());assert.equal(result.agreement.answers.disclosure_draft_id,id);assert.equal(edits(f)[0].body.agreementData.disclosure_draft_id,id);
});
test('fresh version, source, capability, signing reservation and account checks reject before editing',async()=>{
 for(const change of ['version','source','capability','journal','account','device']){
  const f=await fixture(),s=f.session(),opened=await s.openEditAgreement(f.saved.agreement.id);
  if(change==='version')f.rows.get(f.saved.agreement.id).version='2026-12-10T00:00:00Z';
  if(change==='source')f.sources[0].source_revision='source-v2';
  if(change==='capability')f.flags.editVersion=undefined;
  if(change==='journal')f.rows.get(f.saved.agreement.id).canEdit=false;
  if(change==='account')f.setOwner('77777777-7777-4777-8777-777777777777');
  if(change==='device')f.values.set(`hof.listing-delivery.${owner}.TXR-1101`,f.saved.agreement.id);
  await assert.rejects(s.save(opened.model.collect()));assert.equal(edits(f).length,0,change);assert.equal(creates(f).length,1);
 }
 const f=await fixture();f.rows.get(f.saved.agreement.id).canEdit=false;await assert.rejects(f.session().openEditAgreement(f.saved.agreement.id));
});
test('answers are snapshotted before pending device/reference or network reads',async()=>{
 const f=await fixture(),s=f.session(),opened=await s.openEditAgreement(f.saved.agreement.id),answers=opened.model.collect();let release;const gate=new Promise(resolve=>release=resolve),read=f.secureStore.getItemAsync;
 f.secureStore.getItemAsync=async(...args)=>{await gate;return read(...args);};const work=s.save(answers);answers.clientNames[0]='Unreviewed later name';answers.agreementData.listing_price='999999';release();const saved=await work;assert.equal(saved.agreement.clientNames[0],f.saved.agreement.clientNames[0]);assert.notEqual(saved.agreement.answers.listing_price,'999999');
});
test('workspace edits the existing document and labels the actual interview Save changes',async()=>{
 const f=await fixture(),ui=representationWorkspaceHost({session:f.session(),initialAgreementId:f.saved.agreement.id,onClose(){},preview},{factory:createListingWorkspace});await ui.flush();const reviewNode=ui.nodes.find(n=>n.type==='DocumentReviewScreen');await reviewNode.props.review.load();assert.equal(reviewNode.props.review.getSnapshot().agreement.canEdit,true);await reviewNode.props.onEdit();ui.render();const props=ui.interview().props;assert.equal(props.editingSavedAgreement,true);props.model.set('foreign_person','no');
 const interview=listingInterviewHost(props);for(let i=0;i<5;i++){interview.button('Continue').props.onPress();interview.render();}assert.ok(interview.button('Save changes'));await interview.button('Save changes').props.onPress();interview.render();await interview.button('Review saved listing').props.onPress();ui.render();const saved=ui.nodes.find(n=>n.type==='DocumentReviewScreen');assert.ok(saved);assert.equal(await saved.props.review.load(),true);assert.equal(saved.props.review.getSnapshot().agreement.id,f.saved.agreement.id);assert.equal(edits(f).length,1);assert.equal(creates(f).length,1);
});
test('lost edit response freezes retry and reopens actual current terms without claiming changes were confirmed',async()=>{
 const f=await fixture(),s=f.session(),opened=await s.openEditAgreement(f.saved.agreement.id);opened.model.set('foreign_person','no');f.flags.lostUpdate=true;
 const interview=listingInterviewHost({model:opened.model,userId:owner,sourceId:opened.source.id,sourceRevision:opened.source.revision,isCurrent:s.isCurrent,editingSavedAgreement:true,onPrepare:a=>s.save(a),onRecover:()=>s.recover(f.code),onClose(){}});
 for(let i=0;i<5;i++){interview.button('Continue').props.onPress();interview.render();}await interview.button('Save changes').props.onPress();interview.render();assert.match(interview.text,/save could not be confirmed/);assert.equal(interview.button('Save changes').props.disabled,true);await interview.button('Check saved agreement').props.onPress();interview.render();assert.match(interview.text,/last changes were not confirmed/);assert.equal(edits(f).length,1);assert.equal(creates(f).length,1);assert.equal(f.rows.get(f.saved.agreement.id).answers.foreign_person,'no');
});

test('actual document and delivery screens expose editing only for editable unsigned listings',async()=>{
 const f=await fixture(),s=f.session(),review=s.createDocumentReview({agreementId:f.saved.agreement.id,requestId:null},preview);let clicks=0;
 const ui=documentReviewHost(review,{onEdit:()=>clicks++});await ui.flush();assert.ok(ui.button('Edit listing terms'));ui.button('Edit listing terms').props.onPress();assert.equal(clicks,1);
 f.rows.get(f.saved.agreement.id).canEdit=false;await ui.button('Refresh saved agreement').props.onPress();ui.render();assert.equal(ui.button('Edit listing terms'),undefined);
 const value={busy:false,phase:'error',agreement:{formCode:'TXR-1101',clientNames:['QA seller'],canEdit:true},recipients:[],error:'Confirm foreign-person status before sending.'};
 const fake={isCurrent:()=>true,getSnapshot:()=>value,subscribe:()=>()=>{},load:async()=>{},dispose(){}};
 const delivery=representationDeliveryHost(fake,{props:{onEdit:()=>clicks++}});await delivery.flush();assert.ok(delivery.button('Edit listing terms'));delivery.button('Edit listing terms').props.onPress();assert.equal(clicks,2);
 for(const patch of [{recoveryPending:true},{recovering:true},{phase:'uncertain'},{phase:'sent'}]){Object.assign(value,{recoveryPending:false,recovering:false,phase:'error'},patch);delivery.render();assert.equal(delivery.button('Edit listing terms'),undefined);}
});
test('workspace edit access errors preserve the existing saved document and offer no duplicate',async()=>{
 const f=await fixture(),ui=representationWorkspaceHost({session:f.session(),initialAgreementId:f.saved.agreement.id,onClose(){},preview},{factory:createListingWorkspace});await ui.flush();f.rows.get(f.saved.agreement.id).canEdit=false;
 await ui.nodes.find(n=>n.type==='DocumentReviewScreen').props.onEdit();ui.render();assert.match(ui.text,/Nothing was changed/);assert.ok(ui.button('Open saved agreement'));assert.equal(ui.interview(),undefined);assert.equal(creates(f).length,1);assert.equal(edits(f).length,0);
});
