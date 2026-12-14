import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareRepresentationDelivery,loadConfirmedRepresentationPdf,sendRepresentationPacket,projectRepresentationSource} from '../src/api/representation-drafts.mjs';
import {owner,row} from './helpers/representation-fixtures.mjs';
const id='22222222-2222-4222-8222-222222222222';
function fixture(){
 const raw=row(id);raw.agreement_data.signer_plan='clients_and_associate';const agreement=projectRepresentationSource(raw,{userId:owner,agreementId:id});
 const review={reviewProtocolVersion:1,agreementId:id,agreementVersion:agreement.version,formCode:'TXR-1507',applySigningOrder:false,packetFingerprint:'a'.repeat(64),readyForDelivery:true,recipients:[{id:'1',name:agreement.clientNames[0],email:'client@example.test',label:'Client 1',emailEditable:true},{id:'associate',name:'QA Agent',email:'agent@example.test',label:'Associate signer (your account)',emailEditable:false}],packet:{pageCount:2,included:['TXR-1507'],informationOnly:[],pending:[],otherDocuments:[]}};
 const result={status:'ok',signwell:{ok:true,reviewProtocolVersion:1,agreementId:id,reviewedAgreementVersion:agreement.version,formCode:'TXR-1507',packetFingerprint:review.packetFingerprint,deliveryConfirmed:true,deliveryState:'sent',documentId:'provider-id',recipientCount:2,testMode:true,signingUrls:['https://private.example.test/token'],message:'PRIVATE'}};
 let current=true;const calls=[],client={auth:{getSession:async()=>({data:{session:{access_token:'fixture',user:{id:owner}}}})}};
 const bytes=new TextEncoder().encode('%PDF-1.7 original selected packet');const headers={'Content-Type':'application/pdf','X-HomeOfferFlow-Agreement-Id':id,'X-HomeOfferFlow-Agreement-Version':agreement.version,'X-HomeOfferFlow-Packet-Fingerprint':review.packetFingerprint};
 const f={agreement,review,result,calls,client,bytes,headers,contacts:{clientEmails:['client@example.test']},setCurrent:v=>current=v};
 f.options={isCurrent:()=>current,fetchImpl:async(url,init)=>{calls.push({url,init,body:JSON.parse(init.body)});const action=JSON.parse(init.body).action;if(action==='preview_native_representation_signing')return new Response(bytes,{headers});return new Response(JSON.stringify(action==='send_native_representation_for_signature'?result:review),{headers:{'Content-Type':'application/json'}});}};
 f.prepare=()=>prepareRepresentationDelivery(client,owner,agreement,f.contacts,f.options);
 return f;
}
test('explicit client contacts prepare a first-party review without sending; private fields are omitted',async()=>{
 const f=fixture();f.review.provider='PRIVATE';const review=await f.prepare();assert.equal(review.readyForDelivery,true);assert.deepEqual(review.deliveryContacts,{clientEmails:['client@example.test']});assert.doesNotMatch(JSON.stringify(review),/PRIVATE|provider/);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].url,'https://www.homeofferflow.com/api/admin-dashboard');assert.deepEqual(f.calls[0].body,{action:'review_native_representation_signing',reviewProtocolVersion:1,agreementId:id,expectedAgreementVersion:f.agreement.version,clientEmails:['client@example.test']});assert.equal(f.calls[0].init.credentials,'omit');
});
test('confirmed PDF uses JSON contacts and proof headers, preserves bytes, and sends no invitations',async()=>{
 const f=fixture(),r=await f.prepare(),bytes=await loadConfirmedRepresentationPdf(f.client,owner,f.agreement,r,f.options);assert.deepEqual(bytes,f.bytes);assert.equal(f.calls[1].body.action,'preview_native_representation_signing');assert.equal(f.calls[1].body.confirmedPacketFingerprint,r.packetFingerprint);assert.deepEqual(f.calls[1].body.clientEmails,['client@example.test']);assert.doesNotMatch(f.calls[1].url,/client|email|fingerprint/);
 f.headers['X-HomeOfferFlow-Packet-Fingerprint']='b'.repeat(64);await assert.rejects(loadConfirmedRepresentationPdf(f.client,owner,f.agreement,r,f.options));
});
test('Send requires an explicit confirmation and posts the exact reviewed contacts to a versioned action',async()=>{
 const f=fixture(),r=await f.prepare();f.calls.length=0;await assert.rejects(sendRepresentationPacket(f.client,owner,f.agreement,r,f.options));assert.equal(f.calls.length,0);
 const result=await sendRepresentationPacket(f.client,owner,f.agreement,r,{...f.options,confirmed:true});assert.equal(f.calls.length,1);assert.equal(f.calls[0].body.action,'send_native_representation_for_signature');assert.deepEqual(f.calls[0].body.confirmedRecipients,r.recipients.map(({id,name,email})=>({id,name,email})));assert.equal(f.calls[0].body.confirmedPacketFingerprint,r.packetFingerprint);assert.equal(f.calls[0].body.expectedAgreementVersion,f.agreement.version);
 assert.deepEqual(result,{agreementId:id,documentId:'provider-id',deliveryState:'sent',recipientCount:2,testMode:true,confirmed:true});assert.doesNotMatch(JSON.stringify(result),/PRIVATE|signingUrls|token/);
});
test('legacy, mismatched, unsent or ambiguous responses never claim delivery or replay Send',async()=>{
 const defects=[s=>delete s.reviewProtocolVersion,s=>s.reviewProtocolVersion=true,s=>s.agreementId=owner,s=>s.reviewedAgreementVersion+='1',s=>s.formCode='TXR-1501',s=>s.packetFingerprint='b'.repeat(64),s=>s.documentId='',s=>s.deliveryConfirmed=false,s=>s.deliveryState='draft',s=>s.recipientCount=1,s=>delete s.testMode];
 for(const mutate of defects){const f=fixture(),r=await f.prepare();f.calls.length=0;mutate(f.result.signwell);await assert.rejects(sendRepresentationPacket(f.client,owner,f.agreement,r,{...f.options,confirmed:true}),e=>e.code==='representation_delivery_unconfirmed'&&e.deliveryUnconfirmed===true&&!/PRIVATE/.test(e.message));assert.equal(f.calls.length,1);}
});
test('old-server review responses cannot enable PDF or Send',async()=>{
 for(const change of [r=>delete r.reviewProtocolVersion,r=>delete r.readyForDelivery,r=>r.readyForDelivery=false,r=>r.recipients[1].email='invalid']){const f=fixture();change(f.review);await assert.rejects(f.prepare());assert.equal(f.calls.length,1);assert.equal(f.calls[0].body.action,'review_native_representation_signing');}
});
test('changed prepared contacts, stale versions and duplicates fail before a delivery request',async()=>{
 for(const change of [(f,r)=>r.deliveryContacts.clientEmails[0]='changed@example.test',(f,r)=>r.recipients[1].email='client@example.test',(f)=>f.agreement.version='2026-12-09T12:00:00Z']){const f=fixture(),r=await f.prepare();f.calls.length=0;change(f,r);await assert.rejects(sendRepresentationPacket(f.client,owner,f.agreement,r,{...f.options,confirmed:true}));assert.equal(f.calls.length,0);}
});
test('an independent broker contact stays explicit and must match the reviewed name and email',async()=>{
 const f=fixture();f.agreement.answers.signer_plan='clients_and_broker';f.contacts.brokerSigner={name:'Selected Broker',email:'broker@example.test'};Object.assign(f.review.recipients[1],{id:'broker',name:'Selected Broker',email:'broker@example.test',label:'Broker signer',emailEditable:true,nameEditable:true});
 const r=await f.prepare();assert.deepEqual(r.deliveryContacts.brokerSigner,f.contacts.brokerSigner);f.calls.length=0;r.deliveryContacts.brokerSigner.name='Other';await assert.rejects(sendRepresentationPacket(f.client,owner,f.agreement,r,{...f.options,confirmed:true}));assert.equal(f.calls.length,0);
});
test('lost responses and account changes stay unconfirmed without exposing raw service errors',async()=>{
 for(const reason of ['network','account']){const f=fixture(),r=await f.prepare();let sends=0;f.options.fetchImpl=async()=>{sends++;if(reason==='network')throw Error('PRIVATE provider diagnostics');f.setCurrent(false);return new Response(JSON.stringify(f.result),{headers:{'Content-Type':'application/json'}});};await assert.rejects(sendRepresentationPacket(f.client,owner,f.agreement,r,{...f.options,confirmed:true}),e=>e.deliveryUnconfirmed===true&&e.code===(reason==='account'?'account_changed':'representation_delivery_unconfirmed')&&!/PRIVATE/.test(e.message));assert.equal(sends,1);}
});
test('preparation snapshots mutable answers and contacts before async session work',async()=>{
 const f=fixture(),oldVersion=f.agreement.version,pending=f.prepare();f.agreement.version='2026-12-09T12:00:00Z';f.contacts.clientEmails[0]='later@example.test';const r=await pending;assert.equal(r.agreementVersion,oldVersion);assert.deepEqual(r.deliveryContacts.clientEmails,['client@example.test']);assert.equal(f.calls[0].body.expectedAgreementVersion,oldVersion);
});
test('confirmed PDF bytes are erased when the signed-in account changes while reading',async()=>{
 const f=fixture(),r=await f.prepare(),data=f.bytes;f.options.fetchImpl=async()=>({ok:true,status:200,headers:new Headers(f.headers),arrayBuffer:async()=>{f.setCurrent(false);return data.buffer;}});await assert.rejects(loadConfirmedRepresentationPdf(f.client,owner,f.agreement,r,f.options),{code:'account_changed'});assert.ok(data.every(byte=>byte===0));
});
