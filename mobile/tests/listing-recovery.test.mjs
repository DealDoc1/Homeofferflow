import test from 'node:test';
import assert from 'node:assert/strict';
import {listingReviewFixture,owner} from './helpers/listing-signing-review-fixture.mjs';
import {prepareListingRecovery,loadListingRecoveryPdf,recoverListingPacket,projectListingRecoveryReview} from '../src/api/listing-drafts.mjs';
async function fixture(code='TXR-1101'){
 const f=await listingReviewFixture(code),base=f.options.fetchImpl;f.row.documentId='qa-provider';f.rows.get(f.row.id).documentId='qa-provider';
 const proof={...structuredClone(f.value),nativeListingDeliveryVersion:1,recoveryProtocolVersion:1,readyForDelivery:true,documentId:'qa-provider',requestFingerprint:'c'.repeat(64)};
 proof.recipients=proof.recipients.map((r,i)=>({...r,email:i===0?'seller@example.test':r.email,emailEditable:false,nameEditable:false}));
 const flags={capability:1,badHeader:null,receiptPatch:null,lost:false,afterResume:null};
 const options={fetchImpl:async(url,init)=>{
  const target=new URL(url),body=init.body?JSON.parse(init.body):null;
  if(target.searchParams.get('scope')==='approved_brokerage_sources'){const response=await base(url,init);return Response.json({...await response.json(),nativeListingRecoveryVersion:flags.capability});}
  f.requests.push({url,init,body});
  if(body.action==='review_native_listing_recovery')return Response.json(proof);
  if(body.action==='preview_native_listing_recovery'){
   const headers={'Content-Type':'application/pdf','X-HomeOfferFlow-Agreement-Id':proof.agreementId,'X-HomeOfferFlow-Agreement-Version':proof.agreementVersion,'X-HomeOfferFlow-Packet-Fingerprint':proof.packetFingerprint,'X-HomeOfferFlow-Review-Fingerprint':proof.reviewFingerprint,'X-HomeOfferFlow-Document-Id':proof.documentId,'X-HomeOfferFlow-Request-Fingerprint':proof.requestFingerprint};if(flags.badHeader)headers[flags.badHeader]='wrong';
   return new Response(new TextEncoder().encode('%PDF-1.7 existing listing'),{headers});
  }
  if(body.action==='recover_native_listing_for_signature'){
   flags.afterResume?.();if(flags.lost)throw Error('PRIVATE lost response');
   return Response.json({status:'ok',signwell:{ok:true,nativeListingDeliveryVersion:1,nativeListingSigningReviewVersion:1,recoveryProtocolVersion:1,agreementId:f.row.id,reviewedAgreementVersion:f.row.version,formCode:code,packetFingerprint:proof.packetFingerprint,reviewFingerprint:proof.reviewFingerprint,requestFingerprint:proof.requestFingerprint,deliveryConfirmed:true,deliveryState:'sent',documentId:'qa-provider',recipientCount:proof.recipients.length,testMode:true,recovered:true,signingUrls:['https://private.example.test'],...flags.receiptPatch}});
  }
  throw Error('Unexpected recovery action');
 }};
 return {...f,proof,recoveryFlags:flags,recoveryOptions:options};
}
test('both forms recover only the same reviewed provider ID without caller contact overrides or reference removal',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){const f=await fixture(code),review=await prepareListingRecovery(f.client,owner,f.row,f.recoveryOptions);assert.ok(review.recipients.every(r=>!r.emailEditable&&!r.nameEditable));const bytes=await loadListingRecoveryPdf(f.client,owner,f.row,review,f.recoveryOptions);assert.equal(new TextDecoder().decode(bytes),'%PDF-1.7 existing listing');const receipt=await recoverListingPacket(f.client,owner,f.row,review,{...f.recoveryOptions,confirmed:true});assert.equal(receipt.documentId,'qa-provider');assert.equal(receipt.recovered,true);assert.doesNotMatch(JSON.stringify(receipt),/private.example|signingUrls/);
  const requests=f.requests.filter(r=>r.body);assert.ok(requests.every(r=>!('clientEmails'in r.body)&&!('brokerSigner'in r.body)&&!('formSourceId'in r.body)));assert.ok(requests.every(r=>r.body.expectedDocumentId==='qa-provider'));assert.equal(requests.filter(r=>r.body.action==='recover_native_listing_for_signature').length,1);assert.equal(f.values.size,1);assert.equal(f.storageCalls.some(c=>c.method==='remove'),false);
 }
});
test('old server, missing provider ID and absent confirmation cannot initiate a recovery send',async()=>{
 const f=await fixture();f.recoveryFlags.capability=undefined;await assert.rejects(prepareListingRecovery(f.client,owner,f.row,f.recoveryOptions),{code:'listing_recovery_server_version'});assert.equal(f.requests.filter(r=>r.body).length,0);
 f.recoveryFlags.capability=1;const review=await prepareListingRecovery(f.client,owner,f.row,f.recoveryOptions),before=f.requests.length;await assert.rejects(recoverListingPacket(f.client,owner,f.row,review,f.recoveryOptions),{code:'listing_confirmation_required'});assert.equal(f.requests.length,before);await assert.rejects(prepareListingRecovery(f.client,owner,{...f.row,documentId:null},f.recoveryOptions),{code:'listing_unconfirmed'});assert.equal(f.requests.length,before);
});
test('foreign recovery IDs, changed versions/fingerprints and editable contacts cannot be presented for resume',async()=>{
 const f=await fixture();for(const patch of [{documentId:'other'},{agreementVersion:'changed'},{requestFingerprint:'bad'},{recoveryProtocolVersion:true},{nativeListingDeliveryVersion:2},{readyForDelivery:false},{recipients:f.proof.recipients.map((r,i)=>({...r,emailEditable:i===0}))}])assert.throws(()=>projectListingRecoveryReview({...f.proof,...patch},f.row,owner),{code:'listing_unconfirmed'});
});
test('every document/request/review PDF header is bound to the original resource',async()=>{
 const f=await fixture(),review=await prepareListingRecovery(f.client,owner,f.row,f.recoveryOptions);for(const key of ['X-HomeOfferFlow-Document-Id','X-HomeOfferFlow-Request-Fingerprint','X-HomeOfferFlow-Review-Fingerprint']){f.recoveryFlags.badHeader=key;await assert.rejects(loadListingRecoveryPdf(f.client,owner,f.row,review,f.recoveryOptions),{code:'listing_unconfirmed'});}assert.equal(f.requests.some(r=>r.body?.action==='recover_native_listing_for_signature'),false);
});
test('unknown or malformed recovery receipts never report success or automatically retry',async()=>{
 for(const mode of ['lost','other-id','wrong-request','not-recovered']){const f=await fixture(),review=await prepareListingRecovery(f.client,owner,f.row,f.recoveryOptions);if(mode==='lost')f.recoveryFlags.lost=true;else f.recoveryFlags.receiptPatch=mode==='other-id'?{documentId:'other'}:mode==='wrong-request'?{requestFingerprint:'0'.repeat(64)}:{recovered:false};
  await assert.rejects(recoverListingPacket(f.client,owner,f.row,review,{...f.recoveryOptions,confirmed:true}),error=>error.code==='listing_delivery_unconfirmed'&&error.deliveryUnconfirmed===true&&!/PRIVATE/.test(error.message));assert.equal(f.requests.filter(r=>r.body?.action==='recover_native_listing_for_signature').length,1);assert.equal(f.values.size,1);
 }
});
test('account changes suppress late recovery confirmation and fixed snapshots cannot acquire later caller edits',async()=>{
 const f=await fixture(),review=await prepareListingRecovery(f.client,owner,f.row,f.recoveryOptions);f.recoveryFlags.afterResume=()=>f.setOwner('77777777-7777-4777-8777-777777777777');await assert.rejects(recoverListingPacket(f.client,owner,f.row,review,{...f.recoveryOptions,confirmed:true}),{code:'account_changed',deliveryUnconfirmed:true});
 const g=await fixture(),prepared=await prepareListingRecovery(g.client,owner,g.row,g.recoveryOptions);let release;g.flags.gate=new Promise(resolve=>{release=resolve;});const work=recoverListingPacket(g.client,owner,g.row,prepared,{...g.recoveryOptions,confirmed:true});await new Promise(r=>setImmediate(r));prepared.recipients[0].email='later@example.test';release();await work;assert.equal(g.requests.find(r=>r.body?.action==='recover_native_listing_for_signature').body.confirmedRecipients[0].email,'seller@example.test');
});
