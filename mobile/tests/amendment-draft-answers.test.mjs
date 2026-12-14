import test from 'node:test';
import assert from 'node:assert/strict';
import {copyAmendmentDraftAnswers,canonicalAmendmentDraftAnswers,createSavedAmendmentInterviewModel} from '../src/amendment/amendment-draft-answers.mjs';
import {createAmendmentInterviewModel} from '../src/amendment/amendment-interview-model.mjs';
import {buildStandaloneCreate,projectStandaloneDraft,loadStandaloneCatalog,saveStandaloneDraft,updateStandaloneDraft,STANDALONE_FORM_CODES} from '../src/api/standalone-form-drafts.mjs';
import {uuidV5} from './helpers/representation-fixtures.mjs';
import {standaloneDraftId} from '../src/data/standalone-draft-id.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sourceId='11111111-1111-4111-8111-111111111111',requestId='22222222-2222-4222-8222-222222222222';
const id=standaloneDraftId(owner,requestId,uuidV5);
function collected(){const m=createAmendmentInterviewModel({userId:owner,initialValues:{propertyAddress:'2 Fictional QA Road',buyerOne:'Buyer QA José 李',sellerOne:'Seller QA','amendmentChange:repairs':true,repairsText:'Agreed repairs — café 李.',amendmentReviewAcknowledgment:true}});try{return m.collect();}finally{m.dispose();}}
function raw(){const {clientNames,...answers}=collected();return {id,userId:owner,formCode:'TREC-39-11',sourceId,sourceRevision:'qa-amendment',clientNames,answers,version:'2026-12-10T12:00:00Z',status:'draft',signingStatus:null,documentId:null,creationFingerprint:'c'.repeat(64),deliveryReserved:false,canEdit:true};}
function fixture(){let row=raw();const calls=[];const flags={capability:1,revision:'qa-amendment'};
 const client={auth:{getSession:async()=>({data:{session:{access_token:'fictional',user:{id:owner}}}})}};
 const options={uuidV5,fetchImpl:async(url,init)=>{const body=init.body?JSON.parse(init.body):null;calls.push(body||'catalog');if(!body)return Response.json({nativeStandaloneDraftVersion:1,nativeAmendmentDraftVersion:flags.capability,sources:[{id:sourceId,form_code:'TREC-39-11',source_revision:flags.revision,status:'approved',authorization_attested:true}]});if(body.action==='update_native_standalone_draft')row={...row,answers:body.answers,clientNames:body.clientNames,version:'2026-12-10T12:00:01Z'};return Response.json({nativeStandaloneDraftVersion:1,agreement:row});}};
 return {client,options,calls,flags,row:()=>row};
}

test('typed native create uses the existing endpoint/envelope without authority, signing or unknown nested fields',()=>{
 const answers=collected(),copy=copyAmendmentDraftAnswers(answers);assert.deepEqual(copy,answers);copy.settlementExpenses.buyer.value='changed';assert.equal(answers.settlementExpenses.buyer.value,'');
 const body=buildStandaloneCreate({formCode:'TREC-39-11',sourceId,sourceRevision:'qa-amendment',requestId,answers});assert.equal(body.action,'create_native_standalone_draft');assert.equal(body.formCode,'TREC-39-11');assert.equal(body.answers.repairsText,answers.repairsText);
 for(const changed of [{...answers,signwellDocumentId:'untrusted'},{...answers,optionFeeCredited:'false'},{...answers,settlementExpenses:{...answers.settlementExpenses,seller:{type:'amount',value:'0',ownerUserId:owner}}}])assert.throws(()=>copyAmendmentDraftAnswers(changed));
});

test('normal picker still excludes the amendment; explicit persistence opt-in requires the new server capability',async()=>{
 const f=fixture();assert.equal(STANDALONE_FORM_CODES.includes('TREC-39-11'),false);assert.deepEqual(await loadStandaloneCatalog(f.client,owner,f.options),[]);
 assert.equal((await loadStandaloneCatalog(f.client,owner,{...f.options,includeAmendmentDrafts:true}))[0].formCode,'TREC-39-11');
 f.flags.capability=undefined;await assert.rejects(saveStandaloneDraft(f.client,owner,{formCode:'TREC-39-11',sourceId,sourceRevision:'qa-amendment',requestId,answers:collected()},f.options),{code:'standalone_server_version'});assert.ok(f.calls.every(x=>x==='catalog'));
});

test('confirmed create/reopen projection hydrates an identical clean editable model and disposal clears access',async()=>{
 const f=fixture();const saved=await saveStandaloneDraft(f.client,owner,{formCode:'TREC-39-11',sourceId,sourceRevision:'qa-amendment',requestId,answers:collected()},f.options);
 assert.equal(saved.id,id);const model=createSavedAmendmentInterviewModel({agreement:saved,userId:owner});assert.deepEqual(model.collect(),collected());assert.equal(model.isDirty(),false);model.dispose();assert.throws(()=>model.getValues());
 assert.throws(()=>createSavedAmendmentInterviewModel({agreement:{...saved,deliveryReserved:true},userId:owner}));
});

test('noncanonical inactive terms, money or mismatched parties cannot be accepted as a saved receipt',()=>{
 const base=raw();for(const changed of [{...base.answers,closingDate:'2027-01-30'},{...base.answers,optionFeeCredited:true},{...base.answers,settlementExpenses:{seller:{type:'amount',value:'10'},buyer:{type:'',value:''}}}])assert.throws(()=>projectStandaloneDraft({...base,answers:changed},{userId:owner,agreementId:id}));
 assert.throws(()=>canonicalAmendmentDraftAnswers({...collected(),clientNames:['Unrelated Buyer','Seller QA']}));
});

test('optimistic same-ID edits retain fingerprint and require capability and pinned source before any write',async()=>{
 const f=fixture(),saved=projectStandaloneDraft(f.row(),{userId:owner,agreementId:id}),answers={...collected(),repairsText:'Updated factual repairs.'};
 f.flags.capability=undefined;await assert.rejects(updateStandaloneDraft(f.client,owner,saved,answers,f.options),{code:'standalone_server_version'});assert.ok(f.calls.every(x=>x==='catalog'));
 f.flags.capability=1;f.flags.revision='changed';await assert.rejects(updateStandaloneDraft(f.client,owner,saved,answers,f.options),{code:'standalone_source_changed'});assert.ok(f.calls.every(x=>x==='catalog'));
 f.flags.revision='qa-amendment';const result=await updateStandaloneDraft(f.client,owner,saved,answers,f.options);assert.equal(result.id,id);assert.equal(result.creationFingerprint,saved.creationFingerprint);assert.notEqual(result.version,saved.version);assert.equal(f.calls.filter(x=>x.action==='update_native_standalone_draft').length,1);
});
