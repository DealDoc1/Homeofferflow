import test from 'node:test';
import assert from 'node:assert/strict';
import {listingReviewFixture as fixture,owner} from './helpers/listing-signing-review-fixture.mjs';
import {prepareListingSigningReview,sendListingPacket,checkListingSigningStatus} from '../src/api/listing-drafts.mjs';
const prepare=f=>prepareListingSigningReview(f.client,owner,f.row,{clientEmails:['seller@example.test']},f.options);
const sends=f=>f.requests.filter(r=>r.body?.action==='send_native_listing_for_signature');
test('delivery requires explicit confirmation, fresh server support and a ready reviewed contact set before any send',async()=>{
 const f=await fixture(),review=await prepare(f),before=f.requests.length;
 await assert.rejects(sendListingPacket(f.client,owner,f.row,review,f.options),{code:'listing_confirmation_required'});assert.equal(f.requests.length,before);
 f.flags.deliveryVersion=undefined;await assert.rejects(sendListingPacket(f.client,owner,f.row,review,{...f.options,confirmed:true}),{code:'listing_delivery_server_version'});assert.equal(sends(f).length,0);assert.equal(f.values.size,1);
});
test('both forms send only exact reviewed contacts/proofs and project a confirmed receipt without private signing URLs',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){const f=await fixture(code),review=await prepare(f),receipt=await sendListingPacket(f.client,owner,f.row,review,{...f.options,confirmed:true}),body=sends(f)[0].body;
  assert.equal(body.nativeListingDeliveryVersion,1);assert.equal(body.confirmed,true);assert.equal(body.expectedAgreementVersion,f.row.version);assert.equal(body.confirmedReviewFingerprint,review.reviewFingerprint);assert.deepEqual(body.confirmedRecipients,review.recipients.map(({id,name,email})=>({id,name,email})));assert.equal(receipt.documentId,'qa-provider');assert.equal(receipt.confirmed,true);assert.doesNotMatch(JSON.stringify(receipt),/signingUrls|private.example/);assert.equal(f.values.size,1);assert.equal(f.storageCalls.some(c=>c.method==='remove'),false);
 }
});
test('lost send replies and provider failures never automatically retry or expose raw diagnostics',async()=>{
 for(const mode of ['lost','error']){const f=await fixture(),review=await prepare(f);if(mode==='lost')f.flags.sendLost=true;else f.flags.sendStatus=503;
  await assert.rejects(sendListingPacket(f.client,owner,f.row,review,{...f.options,confirmed:true}),error=>error.code==='listing_delivery_unconfirmed'&&error.deliveryUnconfirmed===true&&!/PRIVATE/.test(error.message));assert.equal(sends(f).length,1);assert.equal(f.values.size,1);
  const refreshed=await checkListingSigningStatus(f.client,owner,f.row.id,f.options);assert.equal(refreshed.documentId,'qa-provider');assert.equal(refreshed.deliveryState,'sent');assert.equal(sends(f).length,1);
 }
});
test('malformed receipt identity, version, recipient count or confirmation cannot report a successful send',async()=>{
 for(const patch of [{deliveryConfirmed:false},{nativeListingDeliveryVersion:2},{agreementId:owner},{reviewedAgreementVersion:'changed'},{reviewFingerprint:'0'.repeat(64)},{recipientCount:99},{documentId:'https://private.example.test'},{testMode:'true'}]){
  const f=await fixture(),review=await prepare(f);f.flags.receiptPatch=patch;await assert.rejects(sendListingPacket(f.client,owner,f.row,review,{...f.options,confirmed:true}),{code:'listing_delivery_unconfirmed',deliveryUnconfirmed:true});assert.equal(sends(f).length,1);
 }
});
test('status reads revalidate the same owned provider ID and never create, send or reset a request',async()=>{
 const f=await fixture(),review=await prepare(f);await sendListingPacket(f.client,owner,f.row,review,{...f.options,confirmed:true});f.flags.status='Buyer Signatures Complete';const signed=await checkListingSigningStatus(f.client,owner,f.row.id,f.options);assert.equal(signed.deliveryState,'signed');assert.equal(signed.agreement.status,'signed');
 f.flags.status='Viewed';f.flags.afterStatus=stored=>{stored.status='signed';stored.signingStatus='completed';};assert.equal((await checkListingSigningStatus(f.client,owner,f.row.id,f.options)).deliveryState,'signed');f.flags.afterStatus=null;
 f.flags.statusDocumentId='foreign-provider';await assert.rejects(checkListingSigningStatus(f.client,owner,f.row.id,f.options),{code:'listing_unconfirmed'});assert.equal(sends(f).length,1);
 const g=await fixture();await assert.rejects(checkListingSigningStatus(g.client,owner,g.row.id,g.options),{code:'listing_unconfirmed'});assert.equal(g.requests.some(r=>new URL(r.url).pathname==='/api/signwell-status'),false);
});
test('account changes before and after POST are distinguished and suppress late delivery confirmation',async()=>{
 const f=await fixture(),review=await prepare(f);f.setOwner('77777777-7777-4777-8777-777777777777');await assert.rejects(sendListingPacket(f.client,owner,f.row,review,{...f.options,confirmed:true}),{code:'account_changed'});assert.equal(sends(f).length,0);
 const g=await fixture(),prepared=await prepare(g);g.flags.afterSend=()=>g.setOwner('77777777-7777-4777-8777-777777777777');await assert.rejects(sendListingPacket(g.client,owner,g.row,prepared,{...g.options,confirmed:true}),{code:'account_changed',deliveryUnconfirmed:true});assert.equal(sends(g).length,1);
});
test('review snapshots are fixed before catalog waits and later caller edits cannot alter the submitted contacts',async()=>{
 const f=await fixture(),review=await prepare(f);let release;f.flags.gate=new Promise(resolve=>{release=resolve;});const work=sendListingPacket(f.client,owner,f.row,review,{...f.options,confirmed:true});await new Promise(r=>setImmediate(r));review.recipients[0].email='later@example.test';review.deliveryContacts.clientEmails[0]='later@example.test';release();await work;assert.equal(sends(f)[0].body.clientEmails[0],'seller@example.test');assert.equal(sends(f)[0].body.confirmedRecipients[0].email,'seller@example.test');
});
