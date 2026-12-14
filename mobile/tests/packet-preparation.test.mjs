import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareOfferPacket} from '../src/api/packet-preparation.mjs';
const user='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333',version='2026-12-08T12:00:00Z';
const client={auth:{getSession:async()=>({data:{session:{user:{id:user},access_token:'fictional-token'}}})}};
const body={offerId:id,expectedLastUpdated:version,uploadedDisclosureDocs:[]};
function pdf(headers={},bytes='%PDF-1.7\nQA'){
 return new Response(bytes,{status:200,headers:{'Content-Type':'application/pdf','X-HomeOfferFlow-Offer-Id':id,'X-HomeOfferFlow-Offer-Version':'new-version','X-HomeOfferFlow-Packet-Usage':'recorded','X-HomeOfferFlow-Packet-Fingerprint':'a'.repeat(64),...headers}});
}
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
test('native preparation calls only the owned prepare action and verifies saved packet/usage before returning bytes',async()=>{
 const calls=[];const result=await prepareOfferPacket(client,user,body,{fetchImpl:async(url,init)=>{calls.push({url,init});return pdf();}});assert.equal(calls[0].url,'https://www.homeofferflow.com/api/fill-pdf');assert.equal(calls[0].init.headers.Authorization,'Bearer fictional-token');assert.deepEqual(JSON.parse(calls[0].init.body),{action:'prepare_offer_packet',...body,includeIabs:false,expectedIabs:null});assert.equal(result.id,id);assert.equal(result.last_updated,'new-version');assert.equal(result.packetGenerated,true);assert.equal(result.usageRecorded,true);assert.equal(result.signaturesRequested,false);assert.equal(result.bytes[0],37);
});
test('pending optional disclosure stays explicit and never claims the full selected disclosure was included',async()=>{
 const result=await prepareOfferPacket(client,user,body,{fetchImpl:async()=>pdf({'X-HomeOfferFlow-Pending-Documents':'seller_disclosure'})});assert.deepEqual(result.pendingDocuments,['seller_disclosure']);
});
test('missing identity/version/usage and unexpected JSON, bytes or pending metadata never report success',async()=>{
 for(const response of [pdf({'X-HomeOfferFlow-Offer-Id':other}),pdf({'X-HomeOfferFlow-Offer-Version':''}),pdf({'X-HomeOfferFlow-Packet-Fingerprint':''}),pdf({'X-HomeOfferFlow-Packet-Usage':'reserved'}),pdf({'Content-Type':'application/json'}),pdf({},'bad bytes'),pdf({'X-HomeOfferFlow-Pending-Documents':'unexpected'})])await assert.rejects(prepareOfferPacket(client,user,body,{fetchImpl:async()=>response}),{code:'packet_preparation_unconfirmed'});
});
test('invalid versions, identities, IABS choices and oversized bodies fail without dispatch',async()=>{
 let calls=0;const options={fetchImpl:async()=>{calls++;}};for(const change of [{offerId:'bad'},{expectedLastUpdated:undefined},{includeIabs:true},{includeIabs:false,expectedIabs:{id:other}},{uploadedDisclosureDocs:Array(6).fill({})},{uploadedDisclosureDocs:[{base64:'a'.repeat(4*1024*1024)}]}])await assert.rejects(prepareOfferPacket(client,user,{...body,...change},options));await assert.rejects(prepareOfferPacket(client,user,body,{...options,apiBaseUrl:'http://unsafe.invalid'}));assert.equal(calls,0);
});
test('allowance and conflict failures are actionable and raw service/credential messages are hidden',async()=>{
 for(const code of ['packet_allowance_unavailable','offer_draft_conflict','packet_generation_busy','packet_answers_invalid','unknown'])await assert.rejects(prepareOfferPacket(client,user,body,{fetchImpl:async()=>new Response(JSON.stringify({code,error:'private-service-credentials'}),{status:409})}),error=>!error.message.includes('private-service')&&error.code===(code==='unknown'?'packet_preparation_unconfirmed':code));
});
test('same-account token refresh reuses the identical request and never accepts another account',async()=>{
 let calls=0;const bodies=[];const auth={getSession:client.auth.getSession,refreshSession:async()=>({data:{session:{user:{id:user},access_token:'refreshed'}}})};await prepareOfferPacket({auth},user,body,{fetchImpl:async(_url,init)=>{bodies.push(init.body);return ++calls===1?new Response('{}',{status:401}):pdf();}});assert.equal(bodies[0],bodies[1]);auth.refreshSession=async()=>({data:{session:{user:{id:other},access_token:'other-token'}}});await assert.rejects(prepareOfferPacket({auth},user,body,{fetchImpl:async()=>new Response('{}',{status:401})}),{code:'account_changed'});
});
test('late account/epoch responses cannot publish prepared bytes',async()=>{
 let current=true;const gate=deferred(),pending=prepareOfferPacket(client,user,body,{isCurrent:()=>current,fetchImpl:async()=>{await gate.promise;return pdf();}});await Promise.resolve();current=false;gate.resolve();await assert.rejects(pending,{code:'account_changed'});
});
test('whole-operation deadline prevents a late sign-in lookup from dispatching preparation',async()=>{
 const gate=deferred();let calls=0;const pending=prepareOfferPacket({auth:{getSession:async()=>{await gate.promise;return client.auth.getSession();}}},user,body,{timeoutMs:5,fetchImpl:async()=>{calls++;return pdf();}});await assert.rejects(pending,{code:'packet_preparation_unconfirmed'});gate.resolve();await new Promise(r=>setTimeout(r,1));assert.equal(calls,0);
});

test('signed disclosure preparation forwards only the expected server-owned source/hash, never a trusted client receipt',async()=>{let body;const expectedSignedDisclosure={id:other,sha256:'b'.repeat(64)};await prepareOfferPacket(client,user,{...body,offerId:id,expectedLastUpdated:version,expectedSignedDisclosure},{fetchImpl:async(_,init)=>{body=JSON.parse(init.body);return pdf();}});assert.deepEqual(body.expectedSignedDisclosure,expectedSignedDisclosure);let calls=0;await assert.rejects(prepareOfferPacket(client,user,{offerId:id,expectedLastUpdated:version,expectedSignedDisclosure:{...expectedSignedDisclosure,base64:'forged'}},{fetchImpl:async()=>calls++}));assert.equal(calls,0);});
