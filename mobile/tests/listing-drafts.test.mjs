import test from 'node:test';
import assert from 'node:assert/strict';
import {createListingInterviewModel} from '../src/listing/listing-interview-model.mjs';
import {listingSaveFixture,owner,sourceId,requestId,uuidV5,listingValues} from './helpers/listing-save-fixture.mjs';
import {loadListingCatalog,loadListingDraft,saveListingDraft,buildListingCreate,projectListingAgreement,listingDraftId} from '../src/api/listing-drafts.mjs';
const input=(code='TXR-1101')=>({formCode:code,sourceId,sourceRevision:'source-v1',requestId,answers:createListingInterviewModel({formCode:code,userId:owner,initialValues:listingValues[code]}).collect()});
test('typed create matches both native form contracts and carries no caller authority or provider options',()=>{
 for(const code of ['TXR-1101','TXR-1102']){const value=input(code),body=buildListingCreate({...value,agent_user_id:'untrusted',signwell_document_id:'untrusted'});assert.equal(body.action,'create_native_listing_draft');assert.equal(body.nativeListingDraftVersion,1);assert.equal(body.expectedSourceRevision,'source-v1');assert.deepEqual(Object.keys(body).sort(),['action','nativeListingDraftVersion','formCode','formSourceId','expectedSourceRevision','requestId','clientNames','agreementData'].sort());assert.equal('agent_user_id'in body,false);assert.equal('signwell_document_id'in body,false);}
 const bad=input();bad.answers.agreementData._for_signing=true;assert.throws(()=>buildListingCreate(bad),{code:'listing_unconfirmed'});
});
test('fresh capability and exact source revision are required before every write',async()=>{
 const f=listingSaveFixture();f.flags.version=undefined;await assert.rejects(saveListingDraft(f.client,owner,input(),{...f.apiOptions,uuidV5}),{code:'listing_server_version'});assert.equal(f.requests.some(r=>r.init.method==='POST'),false);
 f.flags.version=1;f.sources[0].source_revision='changed';await assert.rejects(saveListingDraft(f.client,owner,input(),{...f.apiOptions,uuidV5}),{code:'listing_source_unavailable'});assert.equal(f.requests.some(r=>r.init.method==='POST'),false);
 const rows=await loadListingCatalog(f.client,owner,f.apiOptions);assert.equal(rows[0].revision,'changed');assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|storage_path/);
});
test('save projects owned responses and read404 is missing only with the native protocol',async()=>{
 const f=listingSaveFixture(),row=await saveListingDraft(f.client,owner,input(),{...f.apiOptions,uuidV5});assert.equal(row.id,listingDraftId(owner,requestId,uuidV5));assert.equal(row.creationFingerprint.length,64);assert.equal((await loadListingDraft(f.client,owner,row.id,f.apiOptions)).id,row.id);
 const id='77777777-7777-4777-8777-777777777777';assert.equal(await loadListingDraft(f.client,owner,id,f.apiOptions),null);f.flags.missingProtocol=true;await assert.rejects(loadListingDraft(f.client,owner,id,f.apiOptions),{code:'listing_unconfirmed'});
 assert.ok(f.requests.every(r=>r.init.credentials==='omit'&&r.init.redirect==='error'));
});
test('malformed and foreign projections fail without leaking extra fields or truncating valid Unicode names',async()=>{
 const f=listingSaveFixture(),row=await saveListingDraft(f.client,owner,input(),{...f.apiOptions,uuidV5}),context={userId:owner,agreementId:row.id};
 const extended={...row,storage_path:'PRIVATE',clientNames:['🙂'.repeat(300)]};const copy=projectListingAgreement(extended,context);assert.equal(copy.clientNames[0],extended.clientNames[0]);assert.equal('storage_path'in copy,false);copy.clientNames[0]='changed';assert.notEqual(extended.clientNames[0],'changed');
 for(const patch of [{userId:'other'},{id:sourceId},{version:'invalid'},{status:'signed',documentId:null},{creationFingerprint:'wrong'},{answers:{...row.answers,storage_path:'PRIVATE'}},{answers:{...row.answers,_for_signing:true}}])assert.throws(()=>projectListingAgreement({...row,...patch},context),{code:'listing_unconfirmed'});
});
test('mutating caller inputs during the catalog request does not change the reviewed write snapshot',async()=>{
 const f=listingSaveFixture(),data=input();let release;const gate=new Promise(resolve=>{release=resolve;});let first=true;const fetch=f.apiOptions.fetchImpl;
 const work=saveListingDraft(f.client,owner,data,{uuidV5,fetchImpl:async(...args)=>{if(first){first=false;await gate;}return fetch(...args);}});await new Promise(r=>setImmediate(r));data.answers.clientNames[0]='Wrong later name';data.sourceRevision='wrong';release();const row=await work;assert.equal(row.clientNames[0],'José QA 李');assert.equal(row.sourceRevision,'source-v1');
});
test('account changes and body limits reject before saving, while API validation remains typed and bounded',async()=>{
 const f=listingSaveFixture();f.setOwner('44444444-4444-4444-8444-444444444444');await assert.rejects(loadListingCatalog(f.client,owner,f.apiOptions),{code:'account_changed'});assert.equal(f.requests.length,0);
 const huge=input();huge.answers.agreementData.special_provisions='字'.repeat(50000);assert.throws(()=>buildListingCreate(huge),{code:'listing_unconfirmed'});
 const g=listingSaveFixture();g.flags.postError='Enter a valid seller email address.';await assert.rejects(saveListingDraft(g.client,owner,input(),{...g.apiOptions,uuidV5}),{code:'listing_validation'});assert.equal(g.rows.size,0);
});
