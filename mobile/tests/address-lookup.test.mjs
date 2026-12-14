import test from 'node:test';
import assert from 'node:assert/strict';
import {getAddressLookupAvailability,loadAddressSuggestions,loadAddressDetails} from '../src/api/address-lookup.mjs';
const user='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const client={auth:{getSession:async()=>({data:{session:{user:{id:user},access_token:'fictional-token'}}})}},json=(body,status=200)=>new Response(JSON.stringify(body),{status});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
test('native address API uses only the canonical authenticated endpoint and bounded projections',async()=>{
 const calls=[],options={fetchImpl:async(url,init)=>{calls.push({url,init});const body=JSON.parse(init.body);return json(body.operation==='capabilities'?{ok:true,enabled:false}:body.operation==='suggest'?{ok:true,suggestions:[{placeId:'QA',label:'QA Address',unrelated:'not returned'}]}:{ok:true,placeId:'QA',formattedAddress:'QA Address',components:[{long_name:'QA',short_name:'QA',types:['route'],unrelated:'not returned'}]});}};
 assert.equal(await getAddressLookupAvailability(client,user,options),false);assert.deepEqual(await loadAddressSuggestions(client,user,'100 QA',session,options),[{placeId:'QA',label:'QA Address'}]);assert.deepEqual(await loadAddressDetails(client,user,'QA',session,options),{placeId:'QA',formattedAddress:'QA Address',components:[{long_name:'QA',short_name:'QA',types:['route']}]});assert.ok(calls.every(call=>call.url==='https://www.homeofferflow.com/api/address-lookup'&&call.init.headers.Authorization==='Bearer fictional-token'));assert.equal(JSON.parse(calls[1].init.body).sessionToken,session);assert.equal(JSON.parse(calls[2].init.body).sessionToken,session);
});
test('invalid queries, IDs, session tokens and insecure origins never dispatch',async()=>{
 let calls=0;const options={fetchImpl:async()=>{calls++;}};for(const query of ['a','ab','a'.repeat(251),'100\nQA'])await assert.rejects(loadAddressSuggestions(client,user,query,session,options),{code:'invalid_address_request'});await assert.rejects(loadAddressDetails(client,user,'../evil',session,options),{code:'invalid_address_request'});await assert.rejects(loadAddressSuggestions(client,user,'100 QA','bad',options));await assert.rejects(getAddressLookupAvailability(client,user,{...options,apiBaseUrl:'http://unsafe.invalid'}));assert.equal(calls,0);
});
test('malformed and error responses show safe text without secret/address diagnostics',async()=>{
 for(const response of [json({ok:false}),json({ok:true,suggestions:{}}),json({ok:true,suggestions:[{placeId:'../bad',label:'QA'}]}),json({error:'private provider token'},500)]){await assert.rejects(loadAddressSuggestions(client,user,'100 QA',session,{fetchImpl:async()=>response}),error=>error.code==='address_lookup_unavailable'&&!/private provider/.test(error.message));}
 await assert.rejects(loadAddressDetails(client,user,'QA',session,{fetchImpl:async()=>json({ok:true,placeId:'Other',formattedAddress:'QA',components:[]})}));await assert.rejects(getAddressLookupAvailability(client,user,{fetchImpl:async()=>json({ok:true})}));
});
test('expired-session retry retains the autocomplete session token and never crosses accounts',async()=>{
 let calls=0;const auth={getSession:client.auth.getSession,refreshSession:async()=>({data:{session:{user:{id:user},access_token:'new-fictional-token'}}})};const bodies=[];await loadAddressSuggestions({auth},user,'100 QA',session,{fetchImpl:async(_url,init)=>{bodies.push(JSON.parse(init.body));return ++calls===1?json({},401):json({ok:true,suggestions:[]});}});assert.equal(calls,2);assert.deepEqual(bodies[0],bodies[1]);auth.refreshSession=async()=>({data:{session:{user:{id:other},access_token:'other-token'}}});await assert.rejects(loadAddressSuggestions({auth},user,'100 QA',session,{fetchImpl:async()=>json({},401)}),{code:'account_changed'});
});
test('late account/epoch responses and external cancellation cannot return address data',async()=>{
 let current=true;const gate=deferred(),pending=loadAddressSuggestions(client,user,'100 QA',session,{isCurrent:()=>current,fetchImpl:async()=>{await gate.promise;return json({ok:true,suggestions:[]});}});await Promise.resolve();current=false;gate.resolve();await assert.rejects(pending,{code:'account_changed'});
 const controller=new AbortController();controller.abort();let calls=0;await assert.rejects(getAddressLookupAvailability(client,user,{signal:controller.signal,fetchImpl:async()=>{calls++;}}));assert.equal(calls,0);
});
test('whole deadline prevents a late sign-in lookup from dispatching requests',async()=>{
 const gate=deferred();let calls=0;const pending=loadAddressSuggestions({auth:{getSession:async()=>{await gate.promise;return client.auth.getSession();}}},user,'100 QA',session,{timeoutMs:5,fetchImpl:async()=>{calls++;return json({ok:true,suggestions:[]});}});await assert.rejects(pending,{code:'address_lookup_unavailable'});gate.resolve();await new Promise(r=>setTimeout(r,1));assert.equal(calls,0);
});
