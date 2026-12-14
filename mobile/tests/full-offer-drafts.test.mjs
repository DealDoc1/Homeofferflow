import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFullOfferDraft,cleanFullOfferData,loadFullOfferInterview,projectFullOfferSource,saveFullOfferInterview,fullOfferSaveFeedback} from '../src/api/full-offer-drafts.mjs';
import {createOfferInterviewModel} from '../src/interview/offer-interview-model.mjs';
import {COMPLETE_AGENT_OFFER_ANSWERS as answers} from './fixtures/offer-interview-answers.mjs';
const owner='12345678-1234-4234-8234-123456789abc',id='22345678-1234-4234-8234-123456789abc',requestId='32345678-1234-4234-8234-123456789abc';
const version='2026-12-08T12:00:00.000Z',newVersion='2026-12-08T12:01:00.000Z';
const data=()=>createOfferInterviewModel({answers}).collect();
const source=(value=data(),extra={})=>({offerId:id,offer:{id,role:'agent',property_address:answers.propAddress,buyer_name:'QA Buyer',buyer_email:answers.buyerEmail,offer_price:500000.55,status:'Draft',last_updated:version,offer_data:value,...extra}});
function fixture(responses,extra={}){
 let user=owner;const calls=[];
 const client={auth:{getSession:async()=>({data:{session:{user:{id:user},access_token:'fictional-token'}}}),refreshSession:async()=>({data:{session:{user:{id:user},access_token:'fictional-refreshed'}}})}};
 const options={timeoutMs:300,fetchImpl:async(url,init)=>{calls.push({url:new URL(url),init});const next=responses.shift();if(next instanceof Error)throw next;if(typeof next==='function')return next();return new Response(JSON.stringify(next),{headers:{'Content-Type':'application/json'}});},...extra};
 return {client,options,calls,switch:()=>{user='42345678-1234-4234-8234-123456789abc';}};
}

test('full DTO preserves conditional terms and zero amounts while stripping all packet/session/upload artifacts',()=>{
 const input={...data(),sellerTemporaryLeaseSpecialProvisions:'QA special provisions',includeAgentIabs:true,_hofOfferId:id,_hof_signature_delivery:{id:'private'},signwell:{document_id:'private'},signingUrl:'https://private.invalid',uploadedDisclosureDocs:[{base64:'private-bytes'}],opaque:{secretFreeBusinessValue:'preserved',status:'approved',user_id:'source-owner',signing_url:'private'}};
 const draft=buildFullOfferDraft(input);assert.equal(Object.keys(draft).length,29);assert.equal(draft.earnest_money,0);assert.equal(draft.option_fee,0);assert.equal(draft.option_days,0);assert.equal(draft.offer_price,500000.55);assert.equal(draft.offer_data.sellerTemporaryLeaseSpecialProvisions,'QA special provisions');assert.equal(draft.offer_data.includeAgentIabs,true);assert.deepEqual(draft.offer_data.opaque,{secretFreeBusinessValue:'preserved',status:'approved',user_id:'source-owner'});
 for(const k of ['_hofOfferId','_hof_signature_delivery','signwell','signingUrl','uploadedDisclosureDocs'])assert.equal(draft.offer_data[k],undefined);assert.equal(draft.user_id,undefined);assert.ok(input.signwell);
});
test('co-buyer removal clears all signing email aliases and invalid amounts fail without writes',()=>{
 const draft=buildFullOfferDraft({...data(),buyer2:'',buyer2Name:'',buyer2Email:'old@example.test',buyer2_email:'old@example.test'});assert.equal(draft.buyer2_name,null);assert.equal(draft.buyer2_email,null);for(const k of ['buyer2','buyer2Name','buyer2Email','buyer2_email'])assert.equal(draft.offer_data[k],undefined);
 for(const patch of [{price:0},{price:'500000.001'},{optionDays:'1.5'},{earnest:-1},{buyer1:'x'.repeat(181)}])assert.throws(()=>buildFullOfferDraft({...data(),...patch}));assert.throws(()=>buildFullOfferDraft({}),e=>e.code==='empty_draft');
});
test('owner source restores all answers and preserves intentional blank answers over summary-column fallbacks',()=>{
 const value=source({...data(),buyerEmail:'',address:'',price:null});const row=projectFullOfferSource(value,id);assert.equal(row.data.buyerEmail,'');assert.equal(row.data.address,'');assert.equal(row.version,version);assert.equal(row.id,id);const loaded=createOfferInterviewModel({offerData:projectFullOfferSource(source(),id).data});assert.equal(loaded.getAnswers().buyer1First,'QA');assert.equal(loaded.getAnswers().optionDays,'0');assert.equal(loaded.collect().price,500000.55);
});
test('prepared sources cannot be edited and terms reuse copies only the exact website allowlist',()=>{
 const prepared=source({...data(),sellerTemporaryLeaseDeposit:'999',generatedAt:'old',buyer2:'Old Buyer',uploadedDisclosureDocs:[{base64:'private'}]},{generated_at:version,status:'Sent'});assert.throws(()=>projectFullOfferSource(prepared,id),e=>e.code==='offer_prepared');const reused=projectFullOfferSource(prepared,id,{mode:'terms'});assert.equal(reused.id,null);assert.equal(reused.version,null);assert.equal(reused.data.financing,'cash');assert.equal(reused.data.buyer1,undefined);assert.equal(reused.data.address,undefined);assert.equal(reused.data.price,undefined);assert.equal(reused.data.sellerTemporaryLeaseDeposit,undefined);assert.equal(reused.data.uploadedDisclosureDocs,undefined);
 const model=createOfferInterviewModel({offerData:reused.data});assert.equal(model.getAnswers().termsAccepted,false);assert.equal(model.getAnswers().buyer1First,'');
});
test('read uses existing source scope, guards identity and does not expose record operational fields',async()=>{
 const f=fixture([source()]);const row=await loadFullOfferInterview(f.client,owner,id,f.options);assert.equal(row.id,id);assert.equal(f.calls[0].url.searchParams.get('scope'),'agent_offer_source');assert.equal(f.calls[0].url.searchParams.get('offer_id'),id);assert.equal(row.data.signingUrl,undefined);
 const wrong=fixture([{...source(),offerId:requestId}]);await assert.rejects(loadFullOfferInterview(wrong.client,owner,id,wrong.options));
});
test('new full saves require a caller-owned stable UUID and updates require an explicit version',async()=>{
 const f=fixture([]);assert.throws(()=>saveFullOfferInterview(f.client,owner,{data:data()},f.options));assert.throws(()=>saveFullOfferInterview(f.client,owner,{data:data(),offerId:id},f.options));assert.equal(f.calls.length,0);
});
test('complete create and update use the existing API body and preserve the version token',async()=>{
 const f=fixture([{ok:true,draft:{id:requestId,status:'Draft',last_updated:version}},{ok:true,draft:{id,status:'Draft',last_updated:newVersion}}]);
 assert.equal((await saveFullOfferInterview(f.client,owner,{data:data(),clientRequestId:requestId},f.options)).id,requestId);assert.equal((await saveFullOfferInterview(f.client,owner,{data:data(),offerId:id,expectedLastUpdated:version},f.options)).last_updated,newVersion);
 const create=JSON.parse(f.calls[0].init.body),update=JSON.parse(f.calls[1].init.body);assert.equal(create.clientRequestId,requestId);assert.equal(create.offerId,null);assert.equal(create.draft.offer_data.buyer1,'QA Buyer');assert.equal(update.expectedLastUpdated,version);assert.equal(update.offerId,id);assert.equal(update.clientRequestId,undefined);assert.equal(create.draft.user_id,undefined);
});
test('retry recovery verifies complete terms rather than only buyer and price',async()=>{
 const draft=buildFullOfferDraft(data());const recoveredSource={offerId:requestId,offer:{...source(draft.offer_data).offer,id:requestId}};
 const f=fixture([{ok:true,recovered:true,draft:{id:requestId,status:'Draft',last_updated:version}},recoveredSource]);assert.equal((await saveFullOfferInterview(f.client,owner,{data:data(),clientRequestId:requestId},f.options)).recovered,true);
 const mismatched={...recoveredSource,offer:{...recoveredSource.offer,offer_data:{...draft.offer_data,closingDate:'2027-02-01'}}};const wrong=fixture([{ok:true,recovered:true,draft:{id:requestId,status:'Draft',last_updated:version}},mismatched]);await assert.rejects(saveFullOfferInterview(wrong.client,owner,{data:data(),clientRequestId:requestId},wrong.options),e=>e.code==='draft_request_conflict');assert.equal(wrong.calls.length,2);
});
test('prepared recovery, mismatched save ID and concurrent version changes cannot announce success',async()=>{
 const otherId=fixture([{ok:true,draft:{id,status:'Draft',last_updated:version}}]);await assert.rejects(saveFullOfferInterview(otherId.client,owner,{data:data(),clientRequestId:requestId},otherId.options));
 const f=fixture([()=>new Response(JSON.stringify({code:'offer_draft_conflict',error:'private-token'}),{status:409})]);await assert.rejects(saveFullOfferInterview(f.client,owner,{data:data(),offerId:id,expectedLastUpdated:version},f.options),e=>e.code==='offer_draft_conflict'&&!e.message.includes('private-token'));
 const prepared=fixture([{ok:true,recovered:true,draft:{id:requestId,status:'Sent',last_updated:version}}]);await assert.rejects(saveFullOfferInterview(prepared.client,owner,{data:data(),clientRequestId:requestId},prepared.options),e=>e.code==='offer_prepared');
});
test('account changes and old account epochs stop requests or discard late saves',async()=>{
 let f;f=fixture([()=>{f.switch();return new Response(JSON.stringify({ok:true,draft:{id:requestId,status:'Draft',last_updated:version}}));}]);await assert.rejects(saveFullOfferInterview(f.client,owner,{data:data(),clientRequestId:requestId},f.options),e=>e.code==='account_changed');
 const stale=fixture([],{isCurrent:()=>false});await assert.rejects(loadFullOfferInterview(stale.client,owner,id,stale.options),e=>e.code==='account_changed');assert.equal(stale.calls.length,0);
});
test('whole read deadline includes stuck authentication/body decoding and errors stay sanitized',async()=>{
 const f=fixture([],{timeoutMs:10});f.client.auth.getSession=()=>new Promise(()=>{});await assert.rejects(loadFullOfferInterview(f.client,owner,id,f.options),/could not be loaded/);
 const body=fixture([()=>({ok:true,status:200,json:()=>new Promise(()=>{})})],{timeoutMs:10});await assert.rejects(loadFullOfferInterview(body.client,owner,id,body.options),/could not be loaded/);
 const raw=fixture([new Error('private-provider-token')]);await assert.rejects(loadFullOfferInterview(raw.client,owner,id,raw.options),e=>!e.message.includes('private-provider-token'));
});
test('malformed, oversized and prototype-bearing data cannot bypass payload guards',()=>{
 assert.deepEqual(cleanFullOfferData(JSON.parse('{"__proto__":{"polluted":true},"buyer1":"QA Buyer"}')),{buyer1:'QA Buyer'});assert.equal({}.polluted,undefined);assert.throws(()=>buildFullOfferDraft({...data(),price:Infinity}));
 const f=fixture([]);assert.throws(()=>saveFullOfferInterview(f.client,owner,{data:{...data(),repairsText:'x'.repeat(4*1024*1024)},clientRequestId:requestId},f.options),/too large/);assert.equal(f.calls.length,0);
});
test('customer feedback uses only fixed domain messages, never raw provider text',()=>{
 assert.match(fullOfferSaveFeedback({code:'empty_draft',message:'private-token'}),/Add a property/);assert.doesNotMatch(fullOfferSaveFeedback({code:'unexpected',message:'private-token'}),/private-token/);
});

test('401 recovery reuses the same full save key and token refresh never switches accounts',async()=>{
 const f=fixture([()=>new Response('{}',{status:401}),{ok:true,draft:{id:requestId,status:'Draft',last_updated:version}}]);await saveFullOfferInterview(f.client,owner,{data:data(),clientRequestId:requestId},f.options);assert.equal(f.calls.length,2);assert.equal(f.calls[1].init.headers.Authorization,'Bearer fictional-refreshed');assert.deepEqual(JSON.parse(f.calls[0].init.body),JSON.parse(f.calls[1].init.body));
 let changed;changed=fixture([()=>{changed.switch();return new Response('{}',{status:401});}]);await assert.rejects(saveFullOfferInterview(changed.client,owner,{data:data(),clientRequestId:requestId},changed.options),e=>e.code==='account_changed');assert.equal(changed.calls.length,1);
});
test('null-version legacy drafts stay version-guarded and recovered newer revisions are rejected',async()=>{
 const f=fixture([{ok:true,draft:{id,status:'Draft',last_updated:version}}]);await saveFullOfferInterview(f.client,owner,{data:data(),offerId:id,expectedLastUpdated:null},f.options);assert.equal(JSON.parse(f.calls[0].init.body).expectedLastUpdated,null);
 const row={offerId:requestId,offer:{...source(buildFullOfferDraft(data()).offer_data).offer,id:requestId,last_updated:newVersion}};
 const newer=fixture([{ok:true,recovered:true,draft:{id:requestId,status:'Draft',last_updated:version}},row]);await assert.rejects(saveFullOfferInterview(newer.client,owner,{data:data(),clientRequestId:requestId},newer.options),e=>e.code==='offer_draft_conflict');
});

test('same-account epoch changes during body decoding discard the old response',async()=>{
 let epoch=1,finish;const captured=epoch;const f=fixture([()=>({ok:true,status:200,json:()=>new Promise(r=>{finish=r})})],{isCurrent:()=>captured===epoch});const pending=loadFullOfferInterview(f.client,owner,id,f.options);await new Promise(r=>setImmediate(r));epoch=3;finish(source());await assert.rejects(pending,e=>e.code==='account_changed');
});
test('a timed-out sign-in lookup cannot dispatch a late write after it eventually resolves',async()=>{
 let finish;const f=fixture([],{timeoutMs:10});f.client.auth.getSession=()=>new Promise(r=>{finish=r});const pending=saveFullOfferInterview(f.client,owner,{data:data(),clientRequestId:requestId},f.options);await assert.rejects(pending);finish({data:{session:{user:{id:owner},access_token:'fictional'}}});await new Promise(r=>setImmediate(r));assert.equal(f.calls.length,0);
});

test('legacy uploaded document rows retain only safe filename reattachment cues when reopened',()=>{
 const id='22222222-2222-4222-8222-222222222222';const payload={offerId:id,offer:{id,status:'Draft',role:'agent',last_updated:'version',offer_data:{uploadedDisclosureDocs:[{name:'QA.pdf',base64:'private-pdf-bytes'}]}}};const result=projectFullOfferSource(payload,id);assert.deepEqual(result.data.uploadedDocNames,['QA.pdf']);assert.equal(result.data.uploadedDisclosureDocs,undefined);assert.equal(JSON.stringify(result).includes('private-pdf-bytes'),false);const terms=projectFullOfferSource(payload,id,{mode:'terms'});assert.equal(terms.data.uploadedDocNames,undefined);
});

test('read-only prepared inspection retains saved identity and reports signing while edit remains forbidden',()=>{
 const row=source({...data(),_hof_signature_delivery:{state:'unknown'},uploadedDisclosureDocs:[{name:'QA.pdf',base64:'private'}]},{status:'Generated',generated_at:version});
 const value=projectFullOfferSource(row,id,{mode:'inspect'});assert.equal(value.id,id);assert.equal(value.version,version);assert.equal(value.prepared,true);assert.equal(value.signatureRequestExists,true);assert.equal(value.data._hof_signature_delivery,undefined);assert.equal(value.data.uploadedDisclosureDocs,undefined);assert.throws(()=>projectFullOfferSource(row,id),e=>e.code==='offer_prepared');
});
