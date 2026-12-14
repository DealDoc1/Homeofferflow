import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto,createHash} from 'node:crypto';
import {createContractReviewApi} from '../src/contract-review/contract-review-api.mjs';
import {createContractReviewModel} from '../src/contract-review/contract-review-model.mjs';
import {createContractReviewScreen} from '../src/contract-review/contract-review-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const capability={available:true,contractUploadVersion:1,maxPdfBytes:20*1024*1024,directMaxPdfBytes:3*1024*1024,maxPdfPages:100};
const result=()=>({form:'texas_resale',pageCount:100,checks:['water','broker_compensation','addenda','seller_disclosure','dates','execution'].map(key=>({key,status:'needs_review',page:100,note:'Verify the original PDF.'}))});
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
const tick=()=>new Promise(r=>setImmediate(r));
function fixture({size=4*1024*1024,largeTimeoutMs=180000}={}){
 const original=new Uint8Array(size);original.set(new TextEncoder().encode('%PDF-1.7 original native contract'));
 const events=[],buffers=[],flags={current:true,owner,capability:{...capability},uploadGate:null,uploadStarted:null,loseReview:false,badReceipt:false};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:flags.owner},access_token:'fictional'}}})},storage:{from:bucket=>({uploadToSignedUrl:async(path,token,body,options)=>{assert.equal(bucket,'contract-review-uploads');assert.equal(path,`${owner}/${id}.pdf`);assert.equal(token,'fictional-token');assert.deepEqual(options,{contentType:'application/pdf',upsert:false});buffers.push(new Uint8Array(body));events.push(['storage',createHash('sha256').update(new Uint8Array(body)).digest('hex')]);flags.uploadStarted?.resolve();if(flags.uploadGate)await flags.uploadGate.promise;return{data:{path}};}})}};
 const fetchImpl=async(url,init)=>{
  assert.equal(url,'https://www.homeofferflow.com/api/ai-offer-review?mode=contract-review');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,'Bearer fictional');
  if(init.method==='GET'){events.push(['availability']);return Response.json(flags.capability);}
  assert.equal(init.headers['Content-Type'],'application/json');assert.equal(init.headers['X-HOF-Contract-Consent'],'true');assert.ok(init.body.length<512);
  const body=JSON.parse(init.body);assert.equal(body.contractUploadVersion,1);events.push([body.action,body]);
  if(body.action==='prepare_upload')return Response.json({contractUploadVersion:1,maxPdfBytes:capability.maxPdfBytes,uploadId:id,upload:{bucket:flags.badReceipt?'agent-documents':'contract-review-uploads',path:`${owner}/${id}.pdf`,token:'fictional-token'}});
  assert.equal(body.action,'review_upload');assert.deepEqual(Object.keys(body).sort(),['action','contractUploadVersion','uploadId']);if(flags.loseReview)throw Error('PRIVATE response lost');return Response.json(result());
 };
 const request=createContractReviewApi({client,fetchImpl,digest:bytes=>webcrypto.subtle.digest('SHA-256',bytes),largeTimeoutMs});
 const run=options=>request({userId:owner,isCurrent:()=>flags.current,bytes:original,consent:true,...options});
 return{original,flags,events,buffers,client,request,run,fetchImpl};
}
test('20MB native bytes are hashed and uploaded as an ArrayBuffer; only small versioned metadata reaches the API',async()=>{
 const f=fixture({size:20*1024*1024}),hash=createHash('sha256').update(f.original).digest('hex');
 assert.equal((await f.request({userId:owner,isCurrent:()=>true})).maxPdfBytes,20*1024*1024);
 const review=await f.run();assert.equal(review.pageCount,100);assert.deepEqual(f.events.map(e=>e[0]),['availability','availability','prepare_upload','storage','review_upload']);
 assert.equal(f.events[2][1].sha256,hash);assert.equal(f.events[3][1],hash);assert.ok(f.buffers[0].every(b=>b===0));assert.equal(createHash('sha256').update(f.original).digest('hex'),hash);
});
test('old servers, unsupported capabilities or missing native hashing never advertise or attempt larger uploads',async()=>{
 const f=fixture();f.flags.capability={available:true};assert.deepEqual(await f.request({userId:owner,isCurrent:()=>true}),{available:true});await assert.rejects(f.run(),{code:'contract_upload_unavailable'});assert.deepEqual(f.events.map(e=>e[0]),['availability','availability']);
 const request=createContractReviewApi({client:f.client,fetchImpl:f.fetchImpl});f.flags.capability={...capability};assert.deepEqual(await request({userId:owner,isCurrent:()=>true}),{available:true});await assert.rejects(request({userId:owner,isCurrent:()=>true,bytes:f.original,consent:true}),/3 MB/);
});
test('capability is rechecked before upload after a server rollback',async()=>{
 const f=fixture();await f.request({userId:owner,isCurrent:()=>true});f.flags.capability.contractUploadVersion=2;await assert.rejects(f.run(),{code:'contract_upload_unavailable'});assert.ok(!f.events.some(e=>e[0]==='prepare_upload'));
});
test('consent, oversized data, foreign accounts and bad receipts cannot start storage or model work',async()=>{
 const f=fixture();await assert.rejects(f.run({consent:false}),/permission/);assert.deepEqual(f.events,[]);
 await assert.rejects(f.run({bytes:new Uint8Array(20*1024*1024+1)}));assert.deepEqual(f.events,[]);
 f.flags.owner=id;await assert.rejects(f.run(),{code:'account_changed'});assert.deepEqual(f.events,[]);
 f.flags.owner=owner;f.flags.badReceipt=true;await assert.rejects(f.run(),{code:'contract_upload_unconfirmed'});assert.ok(!f.events.some(e=>['storage','review_upload'].includes(e[0])));
});
test('lost review response never repeats preparation, storage or generation',async()=>{
 const f=fixture();f.flags.loseReview=true;await assert.rejects(f.run(),{code:'contract_review_unconfirmed'});assert.deepEqual(f.events.map(e=>e[0]),['availability','prepare_upload','storage','review_upload']);assert.ok(f.buffers[0].every(b=>b===0));
});
test('timed-out noncancellable storage finishes cleanup before releasing its private upload bytes',async()=>{
 const f=fixture({largeTimeoutMs:100}),upload=gate(),started=gate();f.flags.uploadGate=upload;f.flags.uploadStarted=started;
 const work=f.run();await started.promise;await assert.rejects(work,{code:'contract_upload_unconfirmed'});assert.ok(f.buffers[0].some(b=>b!==0));
 upload.resolve();await tick();assert.ok(f.buffers[0].every(b=>b===0));assert.ok(!f.events.some(e=>e[0]==='review_upload'));
});
test('account change while storage is pending cannot dispatch or reveal a review',async()=>{
 const f=fixture(),upload=gate(),started=gate();f.flags.uploadGate=upload;f.flags.uploadStarted=started;
 const work=f.run();await started.promise;f.flags.current=false;upload.resolve();await assert.rejects(work,{code:'account_changed'});assert.ok(!f.events.some(e=>e[0]==='review_upload'));assert.ok(f.buffers[0].every(b=>b===0));
});
test('model negotiates the picker/preview limit, requires explicit consent, locks duplicate submit and erases borrowed copies',async()=>{
 const f=fixture(),picked=f.original.slice(),previews=[];
 const model=createContractReviewModel({userId:owner,isCurrent:()=>f.flags.current,request:f.request,choosePdf:async(current,options)=>{assert.equal(options.maxBytes,20*1024*1024);return{name:'Scanned contract — café.pdf',bytes:picked};},previewPdf:async(bytes,current,options)=>{assert.equal(options.maxBytes,20*1024*1024);previews.push(bytes);return{opened:true};}});
 await model.load();assert.equal(model.getSnapshot().maxPdfBytes,20*1024*1024);await model.choose();assert.ok(picked.every(b=>b===0));assert.equal(await model.submit(),false);
 await model.preview();assert.ok(previews[0].every(b=>b===0));model.consent(true);await Promise.all([model.submit(),model.submit()]);assert.equal(f.events.filter(e=>e[0]==='review_upload').length,1);assert.equal(model.getSnapshot().phase,'reviewed');
 f.flags.current=false;assert.equal(model.getSnapshot().fileName,'');assert.equal(model.getSnapshot().review,null);model.dispose();
});
test('closing during a late picker or saved selection clears all original PDF copies',async()=>{
 const picker=gate(),picked=new TextEncoder().encode('%PDF-private');
 const model=createContractReviewModel({userId:owner,isCurrent:()=>true,request:async()=>({available:true}),choosePdf:()=>picker.promise,previewPdf:async()=>({opened:true})});await model.load();const work=model.choose();model.dispose();picker.resolve({name:'Private.pdf',bytes:picked});await work;assert.ok(picked.every(b=>b===0));assert.equal(model.getSnapshot().fileName,'');
});
test('native screen shows negotiated20MB/private-staging copy and remains unchecked until the agent consents',async()=>{
 const f=fixture(),model=createContractReviewModel({userId:owner,isCurrent:()=>true,request:f.request,choosePdf:async()=>({name:'Scanned.pdf',bytes:f.original.slice()}),previewPdf:async()=>({opened:true})});
 const ui=listingInterviewHost({model,onClose(){}},{factory:createContractReviewScreen});await ui.flush();assert.match(ui.text,/up to 20 MB and 100 pages/);assert.match(ui.text,/temporary private storage/);
 await ui.button('Choose PDF').props.onPress();ui.render();assert.equal(ui.button('Review with Gemini').props.disabled,true);ui.nodes.find(n=>n.props.accessibilityRole==='checkbox').props.onPress();ui.render();await ui.button('Review with Gemini').props.onPress();ui.render();assert.match(ui.text,/PDF page 100/);assert.equal(f.events.filter(e=>e[0]==='review_upload').length,1);ui.unmount();
});
