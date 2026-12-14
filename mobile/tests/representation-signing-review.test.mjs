import test from 'node:test';
import assert from 'node:assert/strict';
import {loadRepresentationSigningReview,loadRepresentationSigningPdf,projectRepresentationSigningReview,projectRepresentationSource,MAX_REPRESENTATION_PDF_BYTES} from '../src/api/representation-drafts.mjs';
import {owner,row,packetSelection} from './helpers/representation-fixtures.mjs';
const id='22222222-2222-4222-8222-222222222222';
function fixture(){
 const raw=row(id);raw.agreement_data.signer_plan='clients_and_associate';
 const agreement=projectRepresentationSource(raw,{userId:owner,agreementId:id});
 const body={reviewProtocolVersion:1,agreementId:id,agreementVersion:agreement.version,formCode:agreement.formCode,applySigningOrder:false,packetFingerprint:'a'.repeat(64),recipients:[{id:'1',name:agreement.clientNames[0],email:'',label:'Client 1',emailEditable:true},{id:'associate',name:'QA Agent',email:'qa@example.test',label:'Associate signer (your account)',emailEditable:false}],packet:{pageCount:2,included:['TXR-1507'],informationOnly:[],pending:[],otherDocuments:[]},private:'DO NOT RETURN'};
 let current=true;const calls=[],bytes=new TextEncoder().encode('%PDF-1.7 original unchanged');
 const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fixture'}}})}};
 const headers={'Content-Type':'application/pdf','X-HomeOfferFlow-Agreement-Id':id,'X-HomeOfferFlow-Agreement-Version':agreement.version,'X-HomeOfferFlow-Packet-Fingerprint':body.packetFingerprint};
 const f={raw,agreement,body,client,calls,bytes,headers,setCurrent:v=>current=v};
 f.options={isCurrent:()=>current,fetchImpl:async(url,init)=>{calls.push({url,init});return new URL(url).searchParams.get('scope')?new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}}):new Response(bytes,{headers});}};
 return f;
}
test('native read-only signer review and original PDF use fixed first-party origin and version/proof bindings',async()=>{
 const f=fixture(),review=await loadRepresentationSigningReview(f.client,owner,f.agreement,f.options);
 assert.equal(review.recipients[1].email,'qa@example.test');assert.doesNotMatch(JSON.stringify(review),/DO NOT RETURN|private/);
 const bytes=await loadRepresentationSigningPdf(f.client,owner,f.agreement,review,f.options);assert.deepEqual(bytes,f.bytes);
 for(const call of f.calls){const url=new URL(call.url);assert.equal(url.origin,'https://www.homeofferflow.com');assert.equal(url.searchParams.get('review_packet'),'1');assert.equal(url.searchParams.get('expected_version'),f.agreement.version);assert.equal(call.init.method,'GET');assert.equal(call.init.credentials,'omit');assert.equal(call.init.headers.Authorization,'Bearer fixture');}
 assert.equal(new URL(f.calls[1].url).searchParams.get('packet_fingerprint'),review.packetFingerprint);
 assert.deepEqual(projectRepresentationSigningReview(review,f.agreement,owner),review);
});
test('missing or inconsistent protocol, draft identity, signer role, document choices and version fail closed',async()=>{
 const mutations=[b=>delete b.reviewProtocolVersion,b=>b.reviewProtocolVersion=true,b=>b.agreementId=owner,b=>b.agreementVersion+='1',b=>b.formCode='TXR-1501',b=>b.applySigningOrder=true,b=>b.packetFingerprint='bad',b=>b.recipients.pop(),b=>b.recipients[0].name='Other',b=>b.recipients[0].emailEditable=false,b=>b.recipients[1].id='broker',b=>b.recipients[1].emailEditable=true,b=>b.packet.included.push('IABS'),b=>b.packet.pageCount=0,b=>b.packet.pending=['not complete']];
 for(const mutate of mutations){const f=fixture();mutate(f.body);await assert.rejects(loadRepresentationSigningReview(f.client,owner,f.agreement,f.options),{code:'representation_unconfirmed'});assert.equal(f.calls.length,1);}
});
test('broker missing contacts remain explicitly editable and are never supplied by the app',async()=>{
 const f=fixture();f.agreement.answers.signer_plan='clients_and_broker';Object.assign(f.body.recipients[1],{id:'broker',name:'',email:'',label:'Broker signer',emailEditable:true,nameEditable:true});
 const r=await loadRepresentationSigningReview(f.client,owner,f.agreement,f.options);assert.equal(r.recipients[1].name,'');assert.equal(r.recipients[1].nameEditable,true);
});
test('selected notice and IABS must both be present with IABS information-only',async()=>{
 const f=fixture();f.agreement.documentPackage=packetSelection();f.body.packet.included.push('TXR-1506','IABS');f.body.packet.informationOnly=['IABS'];
 const r=await loadRepresentationSigningReview(f.client,owner,f.agreement,f.options);assert.deepEqual(r.packet.included,['TXR-1507','TXR-1506','IABS']);
 f.body.packet.informationOnly=[];await assert.rejects(loadRepresentationSigningReview(f.client,owner,f.agreement,f.options));
});
test('wrong owner, sent/provider draft and unsupported local signer plans cause no read',async()=>{
 for(const mutate of [a=>a.userId='other',a=>a.status='sent',a=>a.documentId='existing',a=>a.answers.signer_plan='invented',a=>a.version='2026-12-08']){const f=fixture();mutate(f.agreement);await assert.rejects(loadRepresentationSigningReview(f.client,owner,f.agreement,f.options));assert.equal(f.calls.length,0);}
});
test('legacy PDF, missing or mismatched proof headers are rejected before consuming bytes',async()=>{
 for(const header of ['X-HomeOfferFlow-Agreement-Id','X-HomeOfferFlow-Agreement-Version','X-HomeOfferFlow-Packet-Fingerprint'])for(const value of [null,'wrong']){const f=fixture(),review=projectRepresentationSigningReview(f.body,f.agreement,owner);let consumed=false;f.options.fetchImpl=async()=>({ok:true,status:200,headers:new Headers({...f.headers,[header]:value??''}),arrayBuffer:async()=>{consumed=true;return f.bytes.buffer;}});await assert.rejects(loadRepresentationSigningPdf(f.client,owner,f.agreement,review,f.options));assert.equal(consumed,false);}
});
test('PDF content constraints and account changes reject or erase bytes',async()=>{
 for(const defect of ['mime','length','header','oversize','account']){const f=fixture(),review=projectRepresentationSigningReview(f.body,f.agreement,owner);const data=defect==='oversize'?new Uint8Array(MAX_REPRESENTATION_PDF_BYTES+1):defect==='header'?new TextEncoder().encode('bad'):f.bytes;
 if(defect==='mime')f.headers['Content-Type']='text/html';if(defect==='length')f.headers['Content-Length']=String(MAX_REPRESENTATION_PDF_BYTES+1);
 f.options.fetchImpl=async()=>({ok:true,status:200,headers:new Headers(f.headers),arrayBuffer:async()=>{if(defect==='account')f.setCurrent(false);return data.buffer;}});
 await assert.rejects(loadRepresentationSigningPdf(f.client,owner,f.agreement,review,f.options),{code:defect==='account'?'account_changed':'representation_unconfirmed'});
 if(['header','oversize','account'].includes(defect))assert.ok(data.every(b=>b===0));}
});
