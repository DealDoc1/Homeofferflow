// Calls the shipped native API adapters through a real loopback HTTP handler.
// Only this test transport remaps the canonical URL. No live service is contacted.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareOfferPacket} from '../mobile/src/api/packet-preparation.mjs';
import {loadPacketManifest,downloadPreparedOfferPdf,sendPreparedOfferPacket} from '../mobile/src/api/packet-review.mjs';
const [loopback,scenario,partyCount]=process.argv.slice(2);
assert.match(loopback,/^http:\/\/127\.0\.0\.1:\d+$/);
const OWNER='11111111-1111-4111-8111-111111111111',OTHER='44444444-4444-4444-8444-444444444444',OFFER='22222222-2222-4222-8222-222222222222',DOC='33333333-3333-4333-8333-333333333333';
const V1='2026-12-10T12:00:00Z',V3='2026-12-10T12:02:00Z';
const userId=scenario==='foreign'?OTHER:OWNER;
const client={auth:{getSession:async()=>({data:{session:{user:{id:userId},access_token:scenario==='expired'?'fixture-invalid':scenario==='foreign'?'fixture-other':'fixture-owner'}}})}};
const calls=[];
const fetchImpl=async(url,options)=>{const target=new URL(url);assert.equal(target.origin,'https://www.homeofferflow.com');assert.equal(target.pathname,'/api/fill-pdf');calls.push(JSON.parse(options.body).action);return fetch(loopback+target.pathname,{...options,redirect:'error'});};
const options={fetchImpl,timeoutMs:15000};
const input={offerId:OFFER,expectedLastUpdated:V1};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
if(scenario==='forged'){
 const response=await fetchImpl('https://www.homeofferflow.com/api/fill-pdf',{method:'POST',headers:{Authorization:'Bearer fixture-owner','Content-Type':'application/json'},body:JSON.stringify({...input,action:'prepare_offer_packet',offerData:{buyerEmail:'attacker@example.test'}})});
 assert.equal(response.status,422);assert.equal((await response.json()).code,'packet_answers_invalid');
 console.log(JSON.stringify({scenario,refused:true,calls}));
}else if(['foreign','expired'].includes(scenario)){
 await assert.rejects(prepareOfferPacket(client,userId,input,options),error=>error.code===(scenario==='foreign'?'offer_unavailable':'session_expired'));
 assert.deepEqual(calls,['prepare_offer_packet']);console.log(JSON.stringify({scenario,refused:true,calls}));
}else{
 const prepared=await prepareOfferPacket(client,userId,input,options);
 assert.equal(prepared.signaturesRequested,false);assert.equal(prepared.usageRecorded,true);assert.equal(prepared.id,OFFER);assert.ok(prepared.bytes.byteLength>10000);
 const selection={offerId:OFFER,expectedLastUpdated:prepared.last_updated};
 const manifest=await loadPacketManifest(client,userId,selection,options);assert.equal(manifest.readyForDelivery,true);assert.equal(manifest.applySigningOrder,false);assert.equal(manifest.recipients.length,Number(partyCount));assert.equal(manifest.packetFingerprint,prepared.packetFingerprint);
 const reviewed={...selection,packetFingerprint:scenario==='fingerprint'?'a'.repeat(64):manifest.packetFingerprint};
 if(['stale','fingerprint'].includes(scenario)){
  await assert.rejects(downloadPreparedOfferPdf(client,userId,reviewed,options),error=>error.code==='offer_draft_conflict');
  assert.equal(calls.includes('retry_offer_signature'),false);console.log(JSON.stringify({scenario,refused:true,calls}));
 }else{
  const printed=await downloadPreparedOfferPdf(client,userId,reviewed,options);assert.ok(printed.byteLength>10000);
  const pdfs={preparedSha256:digest(prepared.bytes),printedSha256:digest(printed)};
  if(scenario==='unconfirmed'){
   await assert.rejects(sendPreparedOfferPacket(client,userId,reviewed,options),error=>error.code==='packet_review_unconfirmed');assert.equal(calls.filter(x=>x==='retry_offer_signature').length,1);
   console.log(JSON.stringify({scenario,unconfirmed:true,...pdfs,calls}));
  }else{
   const sent=await sendPreparedOfferPacket(client,userId,reviewed,options);assert.equal(sent.confirmed,true);assert.equal(sent.documentId,DOC);assert.equal(sent.deliveryState,'sent');
   await assert.rejects(sendPreparedOfferPacket(client,userId,reviewed,options),error=>error.code==='offer_draft_conflict');
   const latest=await loadPacketManifest(client,userId,{offerId:OFFER,expectedLastUpdated:V3},options);assert.equal(latest.readyForDelivery,false);
   console.log(JSON.stringify({scenario,confirmed:true,recipientCount:manifest.recipients.length,...pdfs,calls}));
  }
 }
}
