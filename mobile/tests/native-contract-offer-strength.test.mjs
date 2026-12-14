import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {CONTRACT_TERM_FIELDS,projectContractTerms,confirmedContractRequest,projectContractStrength,createContractTermScoreApi} from '../src/contract-review/contract-offer-terms.mjs';
import {createContractReviewApi} from '../src/contract-review/contract-review-api.mjs';
import {createContractReviewModel} from '../src/contract-review/contract-review-model.mjs';
import {createContractReviewScreen} from '../src/contract-review/contract-review-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',bytes=new TextEncoder().encode('%PDF-fictional'),hash=createHash('sha256').update(bytes).digest('hex');
const values={offerPrice:'400000',earnestMoney:'5000',optionDays:'0',optionFee:'0',financing:'conventional',saleContingency:'no',wantsConcessions:'no',concessionAmount:'0',appraisalAddendum:'none',titlePayer:'seller',titleAmendment:'i',survey:'sellerExisting',asIs:'yes',possession:'funding',closingDate:'2040-02-01'};
const proof=()=>({version:1,pdfSha256:hash,confirmationReceipt:'fictional-receipt',candidates:CONTRACT_TERM_FIELDS.map(([key])=>({key,value:values[key],status:'observed',page:100}))});
const review=()=>({form:'texas_resale',pageCount:100,contractTermReviewVersion:1,termReview:proof(),checks:['water','broker_compensation','addenda','seller_disclosure','dates','execution'].map(key=>({key,status:'needs_review',page:100,note:'Verify original.'}))});
const strength=(asOf='2040-01-01')=>({contractTermReviewVersion:1,ready:true,pdfSha256:hash,asOf,basis:'confirmed_uploaded_terms',marketMode:'terms_only',score:88,strengths:['Clear terms'],risks:['Verify rights'],suggestions:['Review original']});
const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fixture'}}})}};
const digest=async value=>new Uint8Array(createHash('sha256').update(value).digest()).buffer;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(overrides={}){
 const calls=[],state={current:true};const model=createContractReviewModel({userId:owner,isCurrent:()=>state.current,request:async input=>{calls.push(input);return input.bytes?review():{available:true,contractTermReviewVersion:1};},scoreRequest:async input=>{calls.push(input);return strength(input.asOf);},choosePdf:async()=>({name:'<img onerror=bad> — café.pdf',bytes:bytes.slice()}),previewPdf:async()=>({opened:true}),...overrides});
 const ready=async()=>{await model.load();await model.choose();model.consent(true);await model.submit();model.setAsOf('2040-01-01');};return{model,calls,state,ready};
}
test('native schema regeneration is synchronized with the real browser schema',()=>{execFileSync(process.execPath,[new URL('../../scripts/build_native_contract_term_schema.mjs',import.meta.url).pathname,'--check']);assert.equal(CONTRACT_TERM_FIELDS.length,15);});
test('native projection keeps source-page100, canonical choices and zero values; malformed fields cannot become evidence',()=>{
 assert.equal(projectContractTerms(proof(),100).candidates[2].value,'0');
 for(const mutate of [p=>p.candidates.pop(),p=>p.candidates[1]=p.candidates[0],p=>p.candidates[0].page=101,p=>p.candidates[0].value='<script>',p=>p.candidates[4].value='madeup',p=>p.candidates[0].status='compliant']){const p=proof();mutate(p);assert.throws(()=>projectContractTerms(p,100));}
});
test('native extraction negotiates exactly, hashes original bytes and accepts only source-matching responses',async()=>{
 const calls=[];const request=createContractReviewApi({client,digest,fetchImpl:async(url,init)=>{calls.push({url,init});return Response.json(init.method==='GET'?{available:true,contractTermReviewVersion:1}:review());}});
 assert.deepEqual(await request({userId:owner,isCurrent:()=>true}),{available:true,contractTermReviewVersion:1});
 const result=await request({userId:owner,isCurrent:()=>true,bytes,consent:true,termReviewVersion:1});assert.equal(result.termReview.pdfSha256,hash);assert.equal(calls[1].init.headers['X-HOF-Contract-Term-Review'],'1');assert.deepEqual(new Uint8Array(calls[1].init.body),bytes);
 const wrong=createContractReviewApi({client,digest,fetchImpl:async()=>Response.json({...review(),termReview:{...proof(),pdfSha256:'f'.repeat(64)}})});await assert.rejects(wrong({userId:owner,isCurrent:()=>true,bytes,consent:true,termReviewVersion:1}));
});
test('native legacy availability and POST never opt into term extraction without native digest support',async()=>{
 const calls=[];const request=createContractReviewApi({client,fetchImpl:async(url,init)=>{calls.push(init);const r=review();delete r.contractTermReviewVersion;delete r.termReview;return Response.json(init.method==='GET'?{available:true,contractTermReviewVersion:1}:r);}});
 assert.deepEqual(await request({userId:owner,isCurrent:()=>true}),{available:true});await request({userId:owner,isCurrent:()=>true,bytes,consent:true});assert.equal(calls[1].headers['X-HOF-Contract-Term-Review'],undefined);
});
test('confirmed strength adapter makes one bounded authenticated JSON request without PDF upload or model retry',async()=>{
 const calls=[];const score=createContractTermScoreApi({client,fetchImpl:async(url,init)=>{calls.push({url,init});return Response.json(strength());}});
 const value=await score({userId:owner,isCurrent:()=>true,proof:proof(),terms:values,asOf:'2040-01-01',confirmed:true});assert.equal(value.score,88);assert.equal(calls.length,1);const {init}=calls[0],body=JSON.parse(init.body);
 assert.equal(body.action,'score_uploaded_terms');assert.equal(body.terms.optionDays,'0');assert.equal(body.contractUploadVersion,undefined);assert.equal(init.headers['X-HOF-Contract-Term-Review'],'1');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.ok(init.body.length<4096);
});
test('missing confirmation, unknown or empty term never reaches the scoring transport',async()=>{
 let calls=0;const score=createContractTermScoreApi({client,fetchImpl:async()=>{calls++;}});
 for(const changes of [{confirmed:false},{terms:{...values,offerPrice:''}},{terms:{...values,extra:'x'}},{terms:{...values,financing:'imaginary'}}])await assert.rejects(score({userId:owner,isCurrent:()=>true,proof:proof(),terms:values,asOf:'2040-01-01',confirmed:true,...changes}));assert.equal(calls,0);
});
test('score adapter suppresses account changes, foreign PDF replies and private transport errors without retry',async()=>{
 let current=true,finish;const score=createContractTermScoreApi({client,fetchImpl:()=>new Promise(resolve=>finish=resolve)}),work=score({userId:owner,isCurrent:()=>current,proof:proof(),terms:values,asOf:'2040-01-01',confirmed:true});await tick();current=false;finish(Response.json(strength()));await assert.rejects(work,/account changed/);
 assert.throws(()=>projectContractStrength({...strength(),pdfSha256:'f'.repeat(64)},proof(),'2040-01-01'));
 let calls=0;const bad=createContractTermScoreApi({client,fetchImpl:async()=>{calls++;throw Error('PRIVATE_TOKEN should not reach UI');}});await assert.rejects(bad({userId:owner,isCurrent:()=>true,proof:proof(),terms:values,asOf:'2040-01-01',confirmed:true}),error=>!error.message.includes('PRIVATE_TOKEN'));assert.equal(calls,1);
});
test('model requires explicit confirmation, preserves zeros, resets on edits/date/file changes and never repeats generation',async()=>{
 const f=fixture();await f.ready();assert.equal(f.model.getSnapshot().terms.optionDays,'0');await f.model.score();assert.equal(f.calls.filter(x=>x.proof).length,0);f.model.confirm(true);await f.model.score();assert.equal(f.model.getSnapshot().strength.score,88);
 f.model.setTerm('offerPrice','410000');assert.equal(f.model.getSnapshot().strength,null);assert.equal(f.model.getSnapshot().confirmed,false);f.model.confirm(true);await f.model.score();f.model.setAsOf('2040-01-02');assert.equal(f.model.getSnapshot().strength,null);assert.equal(f.model.getSnapshot().confirmed,false);
 assert.equal(f.calls.filter(x=>x.bytes).length,1);await f.model.choose();assert.deepEqual(f.model.getSnapshot().terms,{});assert.equal(f.model.getSnapshot().review,null);f.model.dispose();
});
test('model rejects incomplete terms locally and copy-isolates mutable snapshots',async()=>{
 const f=fixture();await f.ready();const snapshot=f.model.getSnapshot();snapshot.terms.offerPrice='999';snapshot.review.termReview.candidates[0].value='999';assert.equal(f.model.getSnapshot().terms.offerPrice,'400000');
 f.model.setTerm('offerPrice','');f.model.confirm(true);await f.model.score();assert.match(f.model.getSnapshot().scoreError,/every term/);assert.equal(f.calls.filter(x=>x.proof).length,0);f.model.dispose();
});
test('model edit, account replacement and dispose cannot restore a late stale strength score',async()=>{
 for(const action of ['edit','account','dispose']){
  let finish;const f=fixture({scoreRequest:()=>new Promise(resolve=>finish=resolve)});await f.ready();f.model.confirm(true);const work=f.model.score();if(action==='edit')f.model.setTerm('offerPrice','410000');else if(action==='account')f.state.current=false;else f.model.dispose();finish(strength());await work;
  assert.equal(f.model.getSnapshot().strength,null);if(action!=='edit'){assert.equal(f.model.getSnapshot().fileName,'');assert.deepEqual(f.model.getSnapshot().terms,{});}f.model.dispose();
 }
});
test('native screen exposes source terms, native date/value controls, confirmation and independent score without browser links',async()=>{
 const f=fixture();await f.ready();const ui=listingInterviewHost({model:f.model,onClose(){}},{factory:createContractReviewScreen});await ui.flush(); // mount rechecks availability, retained findings stay reviewable
 await ui.button('Review and confirm extracted terms').props.onPress();ui.render();assert.equal(ui.input('Offer price').props.value,'400000');assert.equal(ui.input('Option period days').props.value,'0');assert.equal(ui.input('Closing date').type,'DateInput');assert.match(ui.text,/PDF page 100/);
 const check=ui.nodes.find(n=>n.props.accessibilityLabel==='I verified all terms against this PDF and its attachments.');check.props.onPress();ui.render();await ui.button('Calculate uploaded contract strength').props.onPress();ui.render();assert.match(ui.text,/88\/100/);assert.match(ui.text,/saved offer and its score are unchanged/);
 ui.input('Offer price').props.onChangeText('410000');ui.render();assert.doesNotMatch(ui.text,/88\/100/);assert.equal(ui.button('Calculate uploaded contract strength').props.disabled,true);ui.unmount();
});
test('native staged PDF retains versioned extraction through prepare/upload/review and verifies exact source hash',async()=>{
 const large=new Uint8Array(4*1024*1024);large.set(bytes);const largeHash=createHash('sha256').update(large).digest('hex'),id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',events=[];
 const request=createContractReviewApi({client:{auth:client.auth,storage:{from:()=>({uploadToSignedUrl:async(path,token,buffer)=>{events.push('storage');assert.deepEqual(new Uint8Array(buffer),large);return{data:{path}};}})}},digest,fetchImpl:async(url,init)=>{
  if(init.method==='GET')return Response.json({available:true,contractTermReviewVersion:1,contractUploadVersion:1,maxPdfBytes:20*1024*1024,directMaxPdfBytes:3*1024*1024,maxPdfPages:100});
  assert.equal(init.headers['X-HOF-Contract-Term-Review'],'1');const body=JSON.parse(init.body);events.push(body.action);
  if(body.action==='prepare_upload'){assert.equal(body.sha256,largeHash);return Response.json({contractUploadVersion:1,uploadId:id,maxPdfBytes:20*1024*1024,upload:{bucket:'contract-review-uploads',path:`${owner}/${id}.pdf`,token:'fixture'}});}
  return Response.json({...review(),termReview:{...proof(),pdfSha256:largeHash}});
 }});
 const result=await request({userId:owner,isCurrent:()=>true,bytes:large,consent:true,termReviewVersion:1});assert.equal(result.termReview.pdfSha256,largeHash);assert.deepEqual(events,['prepare_upload','storage','review_upload']);assert.deepEqual(large.subarray(0,bytes.length),bytes);
});
test('score timeout sends once and returns a safe message even when transport ignores abort',async()=>{
 let calls=0;const request=createContractTermScoreApi({client,timeoutMs:10,fetchImpl:()=>{calls++;return new Promise(()=>{});}});
 await assert.rejects(request({userId:owner,isCurrent:()=>true,proof:proof(),terms:values,asOf:'2040-01-01',confirmed:true}),/No automatic retry/);assert.equal(calls,1);
});
