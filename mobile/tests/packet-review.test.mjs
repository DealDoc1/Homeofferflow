import test from 'node:test';
import assert from 'node:assert/strict';
import {loadPacketManifest,downloadPreparedOfferPdf,sendPreparedOfferPacket} from '../src/api/packet-review.mjs';
const user='11111111-1111-4111-8111-111111111111',offerId='22222222-2222-4222-8222-222222222222',doc='33333333-3333-4333-8333-333333333333',version='2026-12-08T12:00:00Z',fingerprint='a'.repeat(64);
const client={auth:{getSession:async()=>({data:{session:{user:{id:user},access_token:'fictional'}}})}};
const input={offerId,expectedLastUpdated:version,packetFingerprint:fingerprint};
const manifest=()=>({offerId,last_updated:version,packetFingerprint:fingerprint,recipients:[{id:'1',name:'QA Buyer',email:'qa@example.com'}],pendingDocuments:[],readyForDelivery:true,applySigningOrder:false});
const json=value=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
test('review reads only saved packet identity, bounds recipients and strips service fields',async()=>{
 let body;const value=await loadPacketManifest(client,user,input,{fetchImpl:async(_,init)=>{body=JSON.parse(init.body);return json({...manifest(),private:'hidden'});}});assert.deepEqual(body,{action:'describe_prepared_offer',offerId,expectedLastUpdated:version});assert.equal(value.private,undefined);assert.equal(value.recipients[0].email,'qa@example.com');
});
test('mismatched versions, signer identities, sequential delivery and unknown pending forms fail closed',async()=>{
 for(const change of [{offerId:doc},{last_updated:'new'},{packetFingerprint:'bad'},{applySigningOrder:true},{recipients:[]},{recipients:[...manifest().recipients,...manifest().recipients]},{pendingDocuments:['unknown']}])await assert.rejects(loadPacketManifest(client,user,input,{fetchImpl:async()=>json({...manifest(),...change})}),{code:'packet_review_unconfirmed'});
});
test('download verifies PDF type, bytes and all version receipt headers',async()=>{
 const headers={'Content-Type':'application/pdf','X-HomeOfferFlow-Offer-Id':offerId,'X-HomeOfferFlow-Offer-Version':version,'X-HomeOfferFlow-Packet-Fingerprint':fingerprint};
 const bytes=await downloadPreparedOfferPdf(client,user,input,{fetchImpl:async()=>new Response('%PDF-QA',{headers})});assert.equal(bytes[0],37);
 for(const change of [{'Content-Type':'text/html'},{'X-HomeOfferFlow-Packet-Fingerprint':'b'.repeat(64)},{'X-HomeOfferFlow-Offer-Version':'new'},{'X-HomeOfferFlow-Offer-Id':doc}])await assert.rejects(downloadPreparedOfferPdf(client,user,input,{fetchImpl:async()=>new Response('%PDF-QA',{headers:{...headers,...change}})}));
 await assert.rejects(downloadPreparedOfferPdf(client,user,input,{fetchImpl:async()=>new Response('bad',{headers})}));
});
test('send uses explicit guarded retry and requires durable provider confirmation',async()=>{
 const result={offerId,documentId:doc,ok:true,signwell:{ok:true,delivery_state:'sent'}};let body;
 assert.equal((await sendPreparedOfferPacket(client,user,input,{fetchImpl:async(_,init)=>{body=JSON.parse(init.body);return json(result);}})).confirmed,true);assert.deepEqual(body,{action:'retry_offer_signature',...input});
 for(const change of [{offerId:doc},{documentId:'bad'},{deliveryUnconfirmed:true},{signwell:{ok:true,delivery_state:'draft'}},{ok:false}])await assert.rejects(sendPreparedOfferPacket(client,user,input,{fetchImpl:async()=>json({...result,...change})}));
});
test('auth, stale owners, deadlines and safe conflicts cannot publish late private results',async()=>{
 let calls=0;await assert.rejects(loadPacketManifest(client,user,{...input,expectedLastUpdated:undefined},{fetchImpl:async()=>calls++}));assert.equal(calls,0);
 await assert.rejects(loadPacketManifest(client,user,input,{fetchImpl:async()=>new Response(JSON.stringify({code:'offer_draft_conflict',error:'private-token'}),{status:409})}),e=>e.code==='offer_draft_conflict'&&!e.message.includes('private-token'));
 let current=true;await assert.rejects(loadPacketManifest(client,user,input,{isCurrent:()=>current,fetchImpl:async()=>{current=false;return json(manifest());}}),{code:'account_changed'});
 let release;const gate=new Promise(r=>release=r);const pending=loadPacketManifest({auth:{getSession:async()=>{await gate;return client.auth.getSession();}}},user,input,{timeoutMs:5,fetchImpl:async()=>calls++});await assert.rejects(pending);release();await new Promise(r=>setTimeout(r,1));assert.equal(calls,0);
});
