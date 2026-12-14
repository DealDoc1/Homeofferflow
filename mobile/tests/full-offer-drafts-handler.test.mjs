import test from 'node:test';
import {createOfferInterviewSession} from '../src/interview/offer-interview-session.mjs';
import {createFullOfferCreateRecovery} from '../src/data/full-offer-create-recovery.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createOfferInterviewModel} from '../src/interview/offer-interview-model.mjs';
import {saveFullOfferInterview,loadFullOfferInterview} from '../src/api/full-offer-drafts.mjs';
import {COMPLETE_AGENT_OFFER_ANSWERS as answers} from './fixtures/offer-interview-answers.mjs';
const require=createRequire(import.meta.url),{createHandler}=require('../../lib/offer-draft-handler.js');
const owner='12345678-1234-4234-8234-123456789abc',requestId='22345678-1234-4234-8234-123456789abc';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
function setup({loseInsertResponse=false}={}){
 const rows=new Map();let tick=0,inserts=0,patches=0,lost=false;
 const database=async(url,init={})=>{
  const u=new URL(url);
  if(u.pathname==='/auth/v1/user')return json({id:owner});
  if(u.pathname==='/rest/v1/hof_profiles')return json([{role:'agent'}]);
  assert.equal(u.pathname,'/rest/v1/hof_offers');
  const method=init.method||'GET',id=u.searchParams.get('id')?.replace(/^eq\./,''),version=u.searchParams.get('last_updated');
  if(method==='GET')return json([...rows.values()].filter(row=>(!id||row.id===id)&&row.user_id===owner&&(!u.searchParams.has('offer_data->>_hof_native_draft_request_id')||row.offer_data._hof_native_draft_request_id===u.searchParams.get('offer_data->>_hof_native_draft_request_id').replace(/^eq\./,''))));
  if(method==='POST'){
   const body=JSON.parse(init.body);assert.equal(body.user_id,owner);if(rows.has(body.id))return json({error:'duplicate'},409);rows.set(body.id,body);inserts++;
   if(loseInsertResponse&&!lost){lost=true;throw Error('Simulated lost insert response');}return json([body],201);
  }
  if(method==='PATCH'){
   assert.equal(u.searchParams.get('user_id'),`eq.${owner}`);const current=rows.get(id);if(!current||version!==`eq.${current.last_updated}`)return json([]);const updated={...current,...JSON.parse(init.body)};rows.set(id,updated);patches++;return json([updated]);
  }
  throw Error('Unexpected database operation');
 };
 const handler=createHandler({supabaseUrl:'https://fictional-project.invalid',serviceRoleKey:'fictional-service-key',fetchImpl:database,now:()=>`2026-12-08T12:${String(++tick).padStart(2,'0')}:00.000Z`});
 const options={fetchImpl:async(url,init)=>{
  const u=new URL(url);
  if(u.pathname==='/api/admin-dashboard'){
   assert.equal(u.searchParams.get('scope'),'agent_offer_source');const row=rows.get(u.searchParams.get('offer_id'));return row&&row.user_id===owner?json({offerId:row.id,offer:row}):json({error:'unavailable'},404);
  }
  assert.equal(u.pathname,'/api/offer-draft');let code,payload;
  await handler({method:init.method,headers:Object.fromEntries(Object.entries(init.headers).map(([key,value])=>[key.toLowerCase(),value])),body:JSON.parse(init.body)}, {status(value){code=value;return this;},json(value){payload=value;return this;}});
  return json(payload,code);
 }};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fictional-session'}}})}};
 return {rows,client,options,inserts:()=>inserts,patches:()=>patches};
}

test('native full DTO interoperates with the actual server handler and reopens a complete interview',async()=>{
 const f=setup(),model=createOfferInterviewModel({answers});model.setAnswer('repairsText','QA specific repair');const data=model.collect();
 const saved=await saveFullOfferInterview(f.client,owner,{data,clientRequestId:requestId},f.options);assert.equal(saved.id,requestId);assert.equal(f.inserts(),1);
 const loaded=await loadFullOfferInterview(f.client,owner,saved.id,f.options);const reopened=createOfferInterviewModel({role:loaded.role,offerData:loaded.data});assert.equal(reopened.collect().buyer1,'QA Buyer');assert.equal(reopened.getAnswers().optionFee,'0');assert.equal(reopened.getAnswers().propAddress,answers.propAddress);
 reopened.setAnswer('closingDate','2027-02-01');const updated=await saveFullOfferInterview(f.client,owner,{data:reopened.collect(),offerId:loaded.id,expectedLastUpdated:loaded.version},f.options);assert.notEqual(updated.last_updated,saved.last_updated);assert.equal(f.patches(),1);assert.equal(f.rows.get(requestId).offer_data.closingDate,'2027-02-01');
});
test('actual server create recovery plus native full-term verification creates only one record after lost response',async()=>{
 const f=setup({loseInsertResponse:true}),data=createOfferInterviewModel({answers}).collect();const recovered=await saveFullOfferInterview(f.client,owner,{data,clientRequestId:requestId},f.options);assert.equal(recovered.recovered,true);assert.equal(f.inserts(),1);
 const retry=await saveFullOfferInterview(f.client,owner,{data,clientRequestId:requestId},f.options);assert.equal(retry.id,recovered.id);assert.equal(f.inserts(),1);assert.equal(f.rows.size,1);
});
test('actual server refuses stale and prepared updates without changing the original draft',async()=>{
 const f=setup(),data=createOfferInterviewModel({answers}).collect();const saved=await saveFullOfferInterview(f.client,owner,{data,clientRequestId:requestId},f.options);
 f.rows.get(requestId).last_updated='2026-12-08T18:00:00.000Z';await assert.rejects(saveFullOfferInterview(f.client,owner,{data:{...data,closingDate:'2027-02-02'},offerId:requestId,expectedLastUpdated:saved.last_updated},f.options),e=>e.code==='offer_draft_conflict');assert.equal(f.patches(),0);
 f.rows.get(requestId).generated_at='2026-12-08T18:01:00.000Z';await assert.rejects(saveFullOfferInterview(f.client,owner,{data,offerId:requestId,expectedLastUpdated:f.rows.get(requestId).last_updated},f.options),e=>e.code==='offer_prepared');assert.equal(f.patches(),0);assert.equal(f.rows.get(requestId).offer_data.closingDate,answers.closingDate);
});

test('business interview intent survives server-owned account-role derivation without granting another role',async()=>{
 const f=setup(),data=createOfferInterviewModel({role:'investor',answers}).collect();const saved=await saveFullOfferInterview(f.client,owner,{data,clientRequestId:requestId},f.options);assert.equal(f.rows.get(saved.id).role,'agent');assert.equal(f.rows.get(saved.id).user_id,owner);const loaded=await loadFullOfferInterview(f.client,owner,saved.id,f.options);assert.equal(loaded.role,'investor');assert.equal(loaded.data.userType,'investor');
});

test('durable native request recovers a lost HTTP result through the actual handler without duplicate inserts',async()=>{
 const f=setup(),values=new Map(),data=createOfferInterviewModel({answers}).collect();let lost=false;
 const options={...f.options,fetchImpl:async(url,init)=>{const response=await f.options.fetchImpl(url,init);if(new URL(url).pathname==='/api/offer-draft'&&!lost){lost=true;throw Error('Simulated lost HTTP response');}return response;}};
 const make=()=>createFullOfferCreateRecovery({storage:{getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{values.set(key,value);},removeItem:async key=>{values.delete(key);}},createRequestId:()=>requestId,saveOffer:(uid,body,guards)=>saveFullOfferInterview(f.client,uid,body,{...options,...guards}),loadOffer:(uid,id,guards)=>loadFullOfferInterview(f.client,uid,id,{...options,...guards})});
 await assert.rejects(make().save({userId:owner,data}));assert.equal(f.inserts(),1);assert.deepEqual([...values.values()],[requestId]);
 const restored=make(),recovery=await restored.recover({userId:owner});assert.equal(recovery.kind,'saved_offer');assert.equal(recovery.offer.data.buyer1,'QA Buyer');assert.equal(recovery.offer.version,f.rows.get(requestId).last_updated);
 await assert.rejects(restored.save({userId:owner,data:{...data,closingDate:'2027-02-15'}}),{code:'draft_request_conflict'});assert.equal(f.inserts(),1);assert.equal(values.size,1);
 await restored.acknowledge({userId:owner,requestId});assert.equal(values.size,0);await assert.rejects(restored.save({userId:owner,data}),{code:'draft_already_saved'});assert.equal(f.rows.size,1);assert.equal(f.patches(),0);
});

test('native interview session creates, updates and reopens all terms through the real handler',async()=>{
 const f=setup(),values=new Map(),data=createOfferInterviewModel({answers}).collect();
 const options={userId:owner,storage:{getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{values.set(key,value);},removeItem:async key=>{values.delete(key);}},createRequestId:()=>requestId,saveOffer:(uid,body,guards)=>saveFullOfferInterview(f.client,uid,body,{...f.options,...guards}),loadOffer:(uid,id,guards)=>loadFullOfferInterview(f.client,uid,id,{...f.options,...guards})};
 const session=createOfferInterviewSession(options);await session.open();const created=await session.save({data});const updated=await session.save({data:{...data,closingDate:'2027-03-01',optionFee:0}});assert.equal(created.id,updated.id);assert.notEqual(created.last_updated,updated.last_updated);assert.equal(f.inserts(),1);assert.equal(f.patches(),1);assert.equal(values.size,0);
 session.dispose();const reopened=createOfferInterviewSession({...options,mode:'edit',offerId:requestId});const source=await reopened.open();assert.equal(source.data.closingDate,'2027-03-01');assert.equal(source.data.optionFee,0);assert.equal(source.data.buyer1,'QA Buyer');assert.equal(source.version,updated.last_updated);
});
