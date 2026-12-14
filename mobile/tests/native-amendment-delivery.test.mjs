import test from 'node:test';import assert from 'node:assert/strict';
import {actualAmendmentDelivery as evidence,amendmentDeliveryEvidence,amendmentDeliveryFixture} from './helpers/amendment-delivery-fixture.mjs';
import {projectAmendmentDeliveryReview,projectAmendmentRecoveryReview,sendAmendmentPacket,prepareAmendmentRecovery,loadAmendmentRecoveryPdf,recoverAmendmentPacket,checkAmendmentSigningStatus} from '../src/api/amendment-delivery.mjs';
const prepared=data=>({...structuredClone(data.review),deliveryContacts:{clientEmails:data.review.recipients.map(r=>r.email)}});
test('native send exactly matches actual backend envelopes and sanitized confirmed receipts for all four party counts',async()=>{
 for(const [buyers,sellers]of [[1,1],[1,2],[2,1],[2,2]]){
  const data=buyers===2&&sellers===2?evidence:amendmentDeliveryEvidence(buyers,sellers),f=amendmentDeliveryFixture(data);
  const result=await sendAmendmentPacket(f.client,data.userId,data.agreement,prepared(data),{...f.options,confirmed:true});assert.equal(result.confirmed,true);assert.equal(result.recipientCount,buyers+sellers);assert.equal(result.documentId,data.receipt.signwell.documentId);
  const call=f.calls.find(c=>c.body?.action==='send_native_amendment_for_signature');assert.deepEqual(call.body,data.sendBody);assert.equal(call.init.credentials,'omit');assert.equal(call.init.redirect,'error');assert.equal(call.init.cache,'no-store');assert.equal(result.signingUrls,undefined);
 }
});
test('confirmation, capability, source/party drift and broker overrides cannot reach a signing POST',async()=>{
 for(const defect of ['confirmation','capability','recipient','contacts','broker','version']){
  const f=amendmentDeliveryFixture(),review=prepared(evidence);if(defect==='capability')f.state.capability=false;if(defect==='recipient')review.recipients[0].name='wrong';if(defect==='contacts')review.deliveryContacts.clientEmails[0]='wrong@example.test';if(defect==='broker')review.deliveryContacts.brokerSigner={};if(defect==='version')review.agreementVersion='changed';
  await assert.rejects(sendAmendmentPacket(f.client,evidence.userId,evidence.agreement,review,{...f.options,confirmed:defect!=='confirmation'}));assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,0);
 }
});
test('lost signing reply and 401 are never automatically retried or refreshed',async()=>{
 const f=amendmentDeliveryFixture();f.state.lostSend=true;await assert.rejects(sendAmendmentPacket(f.client,evidence.userId,evidence.agreement,prepared(evidence),{...f.options,confirmed:true}),e=>e.deliveryUnconfirmed===true);assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,1);
 const denied=amendmentDeliveryFixture(),original=denied.options.fetchImpl;let posts=0,refresh=0;denied.client.auth.refreshSession=()=>{refresh++;};denied.options.fetchImpl=async(url,init)=>{if(init.body){posts++;return new Response('{}',{status:401});}return original(url,init);};await assert.rejects(sendAmendmentPacket(denied.client,evidence.userId,evidence.agreement,prepared(evidence),{...denied.options,confirmed:true}),e=>e.code==='session_expired'&&e.deliveryUnconfirmed);assert.equal(posts,1);assert.equal(refresh,0);
});
test('prepared recovery binds same provider ID, immutable contacts and exact backend PDF before one explicit continuation',async()=>{
 const f=amendmentDeliveryFixture();f.state.saved=structuredClone(evidence.tracked);
 const review=await prepareAmendmentRecovery(f.client,evidence.userId,evidence.tracked,f.options);assert.equal(review.documentId,evidence.tracked.documentId);assert.ok(review.recipients.every(r=>!r.emailEditable&&!r.nameEditable));
 const pdf=await loadAmendmentRecoveryPdf(f.client,evidence.userId,evidence.tracked,review,f.options);assert.deepEqual(Buffer.from(pdf),Buffer.from(evidence.recoveryPdf,'base64'));pdf.fill(0);
 const receipt=await recoverAmendmentPacket(f.client,evidence.userId,evidence.tracked,review,{...f.options,confirmed:true});assert.equal(receipt.recovered,true);assert.equal(receipt.documentId,evidence.tracked.documentId);assert.deepEqual(f.calls.find(c=>c.body?.action==='recover_native_amendment_for_signature').body,evidence.recoveryBody);assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,0);
});
test('recovery refuses mutable contacts, wrong provider/request/PDF proof and incomplete headers without dispatching',async()=>{
 for(const update of [r=>r.documentId='wrong',r=>r.requestFingerprint='bad',r=>r.packetFingerprint='bad',r=>r.recipients[0].emailEditable=true,r=>r.recipients[0].label='Agent',r=>r.recipients.reverse()]){const review=structuredClone(evidence.recovery);update(review);assert.throws(()=>projectAmendmentRecoveryReview(review,evidence.tracked,evidence.userId));}
 const f=amendmentDeliveryFixture();f.state.saved=structuredClone(evidence.tracked);const original=f.options.fetchImpl;f.options.fetchImpl=async(url,init)=>{if(init.body&&JSON.parse(init.body).action==='preview_native_amendment_recovery')return new Response('%PDF-wrong',{headers:{'Content-Type':'application/pdf','Content-Length':'10'}});return original(url,init);};await assert.rejects(loadAmendmentRecoveryPdf(f.client,evidence.userId,evidence.tracked,evidence.recovery,f.options));assert.equal(f.calls.some(c=>c.body?.action==='recover_native_amendment_for_signature'),false);
});
test('status is reconciled only against the owned same-document readback, never a client invented receipt',async()=>{
 const f=amendmentDeliveryFixture();f.state.saved=structuredClone(evidence.sent);const result=await checkAmendmentSigningStatus(f.client,evidence.userId,evidence.sent.id,f.options);assert.equal(result.deliveryState,'sent');assert.equal(result.agreement.documentId,evidence.sent.documentId);
 f.state.providerState='Buyer Signatures Complete';await assert.rejects(checkAmendmentSigningStatus(f.client,evidence.userId,evidence.sent.id,f.options));
});
test('account changes and unsupported delivery versions cannot leak receipts or start a delayed signing POST',async()=>{
 const f=amendmentDeliveryFixture();f.state.current=false;await assert.rejects(sendAmendmentPacket(f.client,evidence.userId,evidence.agreement,prepared(evidence),{...f.options,confirmed:true}),e=>e.code==='account_changed');assert.equal(f.calls.length,0);
 assert.throws(()=>projectAmendmentDeliveryReview({...prepared(evidence),nativeAmendmentSigningReviewVersion:true},evidence.agreement,evidence.userId));
});
test('timed-out account check cannot dispatch a late signing POST after the caller has returned',async()=>{
 const f=amendmentDeliveryFixture(),session=f.client.auth.getSession;let count=0,resume;const gate=new Promise(resolve=>resume=resolve);f.client.auth.getSession=async()=>{if(++count===4)await gate;return session();};
 await assert.rejects(sendAmendmentPacket(f.client,evidence.userId,evidence.agreement,prepared(evidence),{...f.options,confirmed:true,timeoutMs:10}),e=>e.deliveryUnconfirmed===true);resume();await new Promise(resolve=>setImmediate(resolve));assert.equal(f.calls.filter(c=>c.body?.action==='send_native_amendment_for_signature').length,0);
});
test('wrong version or source receipt is unconfirmed and private signing URLs are never projected',async()=>{
 for(const field of ['nativeAmendmentDeliveryVersion','packetFingerprint','reviewedAgreementVersion']){
  const f=amendmentDeliveryFixture(),original=f.options.fetchImpl;f.options.fetchImpl=async(url,init)=>{if(init.body&&JSON.parse(init.body).action==='send_native_amendment_for_signature'){const value=structuredClone(evidence.receipt);value.signwell[field]=field==='nativeAmendmentDeliveryVersion'?2:'wrong';return Response.json(value);}return original(url,init);};
  await assert.rejects(sendAmendmentPacket(f.client,evidence.userId,evidence.agreement,prepared(evidence),{...f.options,confirmed:true}),e=>e.deliveryUnconfirmed===true);
 }
 const f=amendmentDeliveryFixture(),original=f.options.fetchImpl;f.options.fetchImpl=async(url,init)=>{if(init.body&&JSON.parse(init.body).action==='send_native_amendment_for_signature')return Response.json({...evidence.receipt,signwell:{...evidence.receipt.signwell,signingUrls:['https://private.example.test/sign']}});return original(url,init);};const value=await sendAmendmentPacket(f.client,evidence.userId,evidence.agreement,prepared(evidence),{...f.options,confirmed:true});assert.doesNotMatch(JSON.stringify(value),/private.example|signingUrls/);
});
