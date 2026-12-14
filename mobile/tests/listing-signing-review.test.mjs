import test from 'node:test';
import assert from 'node:assert/strict';
import {listingReviewFixture as fixture,owner} from './helpers/listing-signing-review-fixture.mjs';
import {loadListingSigningReview,prepareListingSigningReview,loadListingSigningReviewPdf,projectListingSigningReview} from '../src/api/listing-drafts.mjs';

test('both listing reviews use capability-gated versioned read-only POSTs and expose the exact owned recipients/packet',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){const f=await fixture(code),review=await loadListingSigningReview(f.client,owner,f.row,f.options);assert.equal(review.formCode,code);assert.equal(review.readyForDelivery,false);assert.equal(f.requests.length,2);assert.deepEqual(f.requests[1].body,{action:'review_native_listing_signing',nativeListingSigningReviewVersion:1,agreementId:f.row.id,expectedAgreementVersion:f.row.version});assert.ok(f.requests.every(r=>r.init.credentials==='omit'&&r.init.redirect==='error'));assert.equal(f.values.size,1);}
});
test('prepared contacts and PDF proof preserve original bytes without sending or acknowledging recovery',async()=>{
 const f=await fixture(),prepared=await prepareListingSigningReview(f.client,owner,f.row,{clientEmails:['  seller@example.test  ']},f.options);assert.equal(prepared.readyForDelivery,true);assert.deepEqual(prepared.deliveryContacts,{clientEmails:['seller@example.test']});
 const bytes=await loadListingSigningReviewPdf(f.client,owner,f.row,prepared,f.options);assert.equal(new TextDecoder().decode(bytes),'%PDF-1.7 original signing packet');assert.equal(f.requests.at(-1).body.confirmedReviewFingerprint,'b'.repeat(64));assert.ok(f.requests.filter(r=>r.body).every(r=>['review_native_listing_signing','preview_native_listing_signing'].includes(r.body.action)));assert.equal(f.values.size,1);assert.equal(f.storageCalls.some(c=>c.method==='remove'),false);
});
test('selected pending/information-only documents and separate actions remain explicit and detached from source metadata',async()=>{
 const f=await fixture();f.row.answers.addenda=['A','B'];f.row.answers.other_documents='Separate survey';f.value.packet.otherDocuments='Separate survey';f.value.packet.pageCount=9;f.value.packet.included.push({code:'A',label:'Information About Brokerage Services',startPage:9,endPage:9,informationOnly:true,storage_path:'PRIVATE'});f.value.packet.pending.push({code:'B',label:'Seller disclosure',reason:'Not prepared'});f.value.packet.remainingActions=['Deliver reports separately'];
 const result=projectListingSigningReview(f.value,f.row,owner);assert.equal(result.packet.included[1].informationOnly,true);assert.equal(result.packet.pending[0].code,'B');assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);result.packet.remainingActions[0]='Changed';assert.equal(f.value.packet.remainingActions[0],'Deliver reports separately');
});
test('wrong owner/version/contact plans, missing selected documents and unaccounted pages cannot confirm a review',async()=>{
 const f=await fixture();for(const mutate of [v=>{v.agreementId=owner;},v=>{v.agreementVersion='changed';},v=>{v.applySigningOrder=true;},v=>{v.recipients[1].id='broker';},v=>{v.packet.included=[];},v=>{v.packet.pageCount=9;},v=>{v.packet.pending=[{code:'A',label:'Unselected'}];},v=>{v.packet.otherDocuments='Wrong';},v=>{v.packet.included[0].informationOnly=true;}]){const value=structuredClone(f.value);mutate(value);assert.throws(()=>projectListingSigningReview(value,f.row,owner),{code:'listing_unconfirmed'});}
 assert.throws(()=>projectListingSigningReview(f.value,{...f.row,userId:'other'},owner),{code:'listing_unconfirmed'});
});
test('old server, invalid contacts, changed proof and HTML fail without a delivery mutation',async()=>{
 const f=await fixture();f.flags.capability=undefined;await assert.rejects(loadListingSigningReview(f.client,owner,f.row,f.options),{code:'listing_review_server_version'});assert.equal(f.requests.some(r=>r.body),false);f.flags.capability=1;
 await assert.rejects(prepareListingSigningReview(f.client,owner,f.row,{clientEmails:['invalid']},f.options),{code:'listing_unconfirmed'});
 const prepared=await prepareListingSigningReview(f.client,owner,f.row,{clientEmails:['seller@example.test']},f.options);f.flags.badProof=true;await assert.rejects(loadListingSigningReviewPdf(f.client,owner,f.row,prepared,f.options),{code:'listing_unconfirmed'});f.flags.badProof=false;f.flags.badMime=true;await assert.rejects(loadListingSigningReviewPdf(f.client,owner,f.row,prepared,f.options),{code:'listing_unconfirmed'});assert.equal(f.values.size,1);
});
test('source snapshots survive caller mutation and account changes suppress later review requests',async()=>{
 const f=await fixture();let release;f.flags.gate=new Promise(resolve=>{release=resolve;});const work=loadListingSigningReview(f.client,owner,f.row,f.options);await new Promise(r=>setImmediate(r));f.row.clientNames[0]='Later edited';f.row.version='changed';release();const result=await work;assert.notEqual(result.recipients[0].name,'Later edited');assert.equal(result.agreementVersion,'2026-12-08T12:00:00Z');
 const g=await fixture();g.setOwner('77777777-7777-4777-8777-777777777777');await assert.rejects(loadListingSigningReview(g.client,owner,g.row,g.options),{code:'account_changed'});assert.equal(g.requests.length,0);
});
