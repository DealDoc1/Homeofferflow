import test from 'node:test';
import assert from 'node:assert/strict';
import {SUPPORT_TYPES,supportRecordId,buildSupportSubmission,loadSupportCatalog,loadSupportReceipt,submitSupportRequest}from'../src/api/native-support.mjs';
import {owner,requestId,uuidV5}from'./helpers/representation-fixtures.mjs';
const input=()=>({requestId,issueType:'bug',message:'Fictional support note'});
function fixture(){
 const requests=[],catalog={nativeFeedbackVersion:1,issueTypes:SUPPORT_TYPES.map(id=>({id,label:'Topic '+id})),maxMessageLength:4000,maxBodyBytes:12000,calibrationScenarios:[1,2,3,4,5].map(n=>'AI-CAL-0'+n)},receipt={id:supportRecordId(owner,requestId,uuidV5),userId:owner,issueType:'bug',createdAt:'2026-12-09T01:00:00Z'},flags={version:1,saved:false,lost:false,status:201};let currentOwner=owner;
 const client={auth:{getSession:async()=>({data:{session:{user:{id:currentOwner},access_token:'fictional'}}}),refreshSession:async()=>({data:{session:{user:{id:currentOwner},access_token:'refreshed'}}})}};
 const options={uuidV5,fetchImpl:async(url,init)=>{
  assert.equal(url,'https://www.homeofferflow.com/api/submit-feedback');const body=JSON.parse(init.body);requests.push({url,init,body});
  if(body.action==='native_feedback_catalog')return Response.json({...catalog,nativeFeedbackVersion:flags.version});
  if(body.action==='native_feedback_status')return Response.json({nativeFeedbackVersion:1,requestId:body.requestId,receipt:flags.saved?receipt:null});
  if(flags.status===201||flags.status===200)flags.saved=true;
  if(flags.lost)throw Error('PRIVATE');return Response.json({nativeFeedbackVersion:1,requestId:body.requestId,receipt},{status:flags.status});
 }};
 return{client,options,requests,catalog,receipt,flags,setOwner:v=>currentOwner=v};
}
test('typed support writes reject authority overrides, unsupported categories and non-anonymized calibration',()=>{
 assert.deepEqual(buildSupportSubmission(input()),{action:'submit_native_feedback',nativeFeedbackVersion:1,requestId,issueType:'bug',nativeMessage:'Fictional support note'});
 for(const patch of [{role:'brokerage_admin'},{email:'other@example.test'},{message:{}},{issueType:'unknown'},{requestId:'bad'},{issueType:'ai_review'},{issueType:'ai_review',anonymized:true,calibrationScenario:{toString:()=> 'AI-CAL-01'}}])assert.throws(()=>buildSupportSubmission({...input(),...patch}),{code:'feedback_validation'});
 assert.equal(buildSupportSubmission({...input(),message:'😀'.repeat(2000)}).nativeMessage.length,4000);assert.throws(()=>buildSupportSubmission({...input(),message:'字'.repeat(4000)}),{code:'feedback_validation'});
});
test('catalog is read-only, whitelisted and required before submitting; an old server cannot receive a support write',async()=>{
 const f=fixture();f.catalog.issueTypes[0].private='PRIVATE';const value=await loadSupportCatalog(f.client,owner,f.options);assert.doesNotMatch(JSON.stringify(value),/PRIVATE/);assert.equal(f.requests[0].body.action,'native_feedback_catalog');assert.equal(f.flags.saved,false);
 f.flags.version=undefined;await assert.rejects(submitSupportRequest(f.client,owner,input(),f.options),{code:'feedback_server_version'});assert.equal(f.requests.some(r=>r.body.action==='submit_native_feedback'),false);
});
test('submission returns only a matching owned deterministic receipt; status before and after submission never submits',async()=>{
 const f=fixture();assert.equal(await loadSupportReceipt(f.client,owner,requestId,f.options),null);assert.deepEqual(await submitSupportRequest(f.client,owner,input(),f.options),f.receipt);assert.deepEqual(await loadSupportReceipt(f.client,owner,requestId,f.options),f.receipt);
 assert.equal(f.requests.filter(r=>r.body.action==='submit_native_feedback').length,1);assert.ok(f.requests.every(r=>r.init.credentials==='omit'&&r.init.redirect==='error'&&r.init.referrerPolicy==='no-referrer'));assert.ok(f.requests.every(r=>!('email'in r.body)&&!('userId'in r.body)&&!('pageUrl'in r.body)));
});
test('lost response can recover the same receipt without a second submission, while conflict and failed readback remain typed',async()=>{
 const f=fixture();f.flags.lost=true;await assert.rejects(submitSupportRequest(f.client,owner,input(),f.options),{code:'feedback_unconfirmed'});assert.deepEqual(await loadSupportReceipt(f.client,owner,requestId,f.options),f.receipt);assert.equal(f.requests.filter(r=>r.body.action==='submit_native_feedback').length,1);
 const g=fixture();g.flags.status=409;await assert.rejects(submitSupportRequest(g.client,owner,input(),g.options),{code:'feedback_request_conflict'});g.flags.status=403;await assert.rejects(submitSupportRequest(g.client,owner,input(),g.options),{code:'feedback_profile_required'});
 for(const patch of [{id:owner},{userId:requestId},{createdAt:'invalid'},{issueType:'other'}]){const h=fixture();Object.assign(h.receipt,patch);await assert.rejects(submitSupportRequest(h.client,owner,input(),h.options),{code:'feedback_unconfirmed'});}
});
test('caller data is snapshotted before catalog/auth work and account changes prevent all later transport',async()=>{
 const f=fixture(),data=input();let release;const gate=new Promise(resolve=>release=resolve),fetch=f.options.fetchImpl;
 const work=submitSupportRequest(f.client,owner,data,{...f.options,fetchImpl:async(...args)=>{await gate;return fetch(...args);}});data.message='Changed later';data.issueType='other';release();await work;assert.equal(f.requests[1].body.nativeMessage,'Fictional support note');assert.equal(f.requests[1].body.issueType,'bug');
 const g=fixture();g.setOwner(requestId);await assert.rejects(submitSupportRequest(g.client,owner,input(),g.options),{code:'account_changed'});assert.equal(g.requests.length,0);
 const h=fixture();let current=true;await assert.rejects(submitSupportRequest(h.client,owner,input(),{...h.options,isCurrent:()=>current,fetchImpl:async(...args)=>{current=false;return h.options.fetchImpl(...args);}}),{code:'account_changed'});assert.equal(h.requests.length,1);
});
test('401 refresh preserves the exact body and same-account guard; unknown transports expire without retry',async()=>{
 const f=fixture(),fetch=f.options.fetchImpl;let attempts=0;const seen=[];
 await submitSupportRequest(f.client,owner,input(),{...f.options,fetchImpl:async(url,init)=>{seen.push(init.body);if(++attempts===1)return Response.json({error:'expired'},{status:401});return fetch(url,init);}});assert.equal(seen[0],seen[1]);assert.equal(f.requests.filter(r=>r.body.action==='submit_native_feedback').length,1);
 const g=fixture();let calls=0;await assert.rejects(loadSupportCatalog(g.client,owner,{...g.options,timeoutMs:5,fetchImpl:()=>{calls++;return new Promise(()=>{});}}),{code:'feedback_unconfirmed'});assert.equal(calls,1);
});
