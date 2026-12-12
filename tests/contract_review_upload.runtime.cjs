const test=require('node:test'),assert=require('node:assert/strict'),{webcrypto,createHash}=require('node:crypto');
const api=require('../assets/contract-review-upload.js');
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const capability={contractUploadVersion:1,maxPdfBytes:20*1024*1024,directMaxPdfBytes:3*1024*1024,maxPdfPages:100};
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(size=4*1024*1024){
 const original=new Uint8Array(size);original.set(new TextEncoder().encode('%PDF-1.7 fictional contract'));
 const file=new Blob([original],{type:'application/pdf'}),events=[],controller=new AbortController();let current=true;
 const receipt={contractUploadVersion:1,uploadId:id,maxPdfBytes:capability.maxPdfBytes,upload:{bucket:'contract-review-uploads',path:`${owner}/${id}.pdf`,token:'fictional-insert-token'}};
 const options={file,userId:owner,capability,consent:true,headers:{Authorization:'Bearer fictional'},isCurrent:()=>current,signal:controller.signal,cryptoImpl:webcrypto,
  client:{storage:{from:bucket=>({uploadToSignedUrl:async(path,token,selected,params)=>{events.push(['upload',bucket,path,params]);assert.equal(selected,file);assert.equal(token,receipt.upload.token);return{data:{path}};}})}},
  fetchImpl:async(url,init)=>{assert.equal(url,'/api/ai-offer-review?mode=contract-review');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');const body=JSON.parse(init.body);assert.equal(body.contractUploadVersion,1);events.push([body.action,body]);return Response.json(body.action==='prepare_upload'?receipt:body.action==='discard_upload'?{closed:true}:{form:'unsupported',pageCount:1,checks:[]});}};
 return {options,original,file,events,receipt,controller,setCurrent:v=>current=v};
}
test('20MB original travels directly to fixed private storage; only bounded metadata reaches review endpoint',async()=>{
 const f=fixture(20*1024*1024),reply=await api.review(f.options);
 assert.equal((await reply.json()).form,'unsupported');assert.deepEqual(f.events.map(e=>e[0]),['prepare_upload','upload','review_upload']);
 const prepare=f.events[0][1];assert.equal(prepare.byteSize,20*1024*1024);assert.equal(prepare.sha256,createHash('sha256').update(f.original).digest('hex'));
 assert.ok(JSON.stringify(prepare).length<512);assert.ok(JSON.stringify(f.events[2][1]).length<512);
 assert.deepEqual(f.events[1][3],{contentType:'application/pdf',upsert:false});assert.deepEqual(new Uint8Array(await f.file.arrayBuffer()),f.original);
});
test('only the exact versioned server capability enables larger files',()=>{
 assert.equal(api.limits(capability).maxBytes,20*1024*1024);
 for(const value of [null,{}, {...capability,contractUploadVersion:true},{...capability,maxPdfBytes:21*1024*1024},{...capability,maxPdfPages:1000}])assert.equal(api.limits(value).maxBytes,3*1024*1024);
});
test('missing consent, over-limit file, account mismatch and non-PDF refuse before any network request',async()=>{
 for(const defect of ['consent','size','account','pdf']){
  const f=fixture();if(defect==='consent')f.options.consent=false;if(defect==='size')f.options.file={size:capability.maxPdfBytes+1,arrayBuffer:async()=>new ArrayBuffer(0)};
  if(defect==='account')f.setCurrent(false);if(defect==='pdf')f.options.file=new Blob(['not a PDF']);
  await assert.rejects(api.review(f.options),{code:'contract_upload_unconfirmed'});assert.deepEqual(f.events,[]);
 }
});
test('foreign owner path, other bucket and invalid capability never reach storage or model review',async()=>{
 for(const defect of ['owner','bucket','version']){
  const f=fixture();if(defect==='owner')f.receipt.upload.path=`${id}/${id}.pdf`;if(defect==='bucket')f.receipt.upload.bucket='agent-documents';if(defect==='version')f.receipt.contractUploadVersion=2;
  await assert.rejects(api.review(f.options),{code:'contract_upload_unconfirmed'});
  assert.ok(!f.events.some(e=>['upload','review_upload'].includes(e[0])));
 }
});
test('a failed direct upload closes its known pending reference and never triggers a model request',async()=>{
 const f=fixture();f.options.client.storage.from=()=>({uploadToSignedUrl:async()=>{throw Error('PRIVATE SDK DIAGNOSTIC');}});
 await assert.rejects(api.review(f.options),error=>error.code==='contract_upload_unconfirmed'&&error.reviewAttempted===false&&!error.message.includes('PRIVATE'));
 assert.deepEqual(f.events.map(e=>e[0]),['prepare_upload','discard_upload']);
});
test('aborting a noncancellable storage upload returns promptly and prevents a late model request',async()=>{
 const f=fixture(),upload=gate(),started=gate();f.options.client.storage.from=()=>({uploadToSignedUrl:async()=>{started.resolve();return upload.promise;}});
 const work=api.review(f.options);await started.promise;f.controller.abort();await assert.rejects(work,{code:'contract_upload_unconfirmed'});
 upload.resolve({data:{}});await tick();assert.deepEqual(f.events.map(e=>e[0]),['prepare_upload']);
});
test('account change after upload suppresses review and never uses the replacement account',async()=>{
 const f=fixture();f.options.client.storage.from=()=>({uploadToSignedUrl:async()=>{f.setCurrent(false);return{data:{}};}});
 await assert.rejects(api.review(f.options),{code:'contract_upload_unconfirmed'});assert.deepEqual(f.events.map(e=>e[0]),['prepare_upload']);
});
test('lost review response is attempted once without replaying review or sending a second file',async()=>{
 const f=fixture(),fetch=f.options.fetchImpl;f.options.fetchImpl=async(url,init)=>{if(JSON.parse(init.body).action==='review_upload'){f.events.push(['review_upload']);throw Error('PRIVATE response lost');}return fetch(url,init);};
 await assert.rejects(api.review(f.options),{code:'contract_upload_unconfirmed',reviewAttempted:true});assert.deepEqual(f.events.map(e=>e[0]),['prepare_upload','upload','review_upload']);
});
test('late local file reads after cancellation are wiped before they can start upload preparation',async()=>{
 const f=fixture(),read=gate();f.options.file={size:100,arrayBuffer:()=>read.promise};
 const work=api.review(f.options);f.controller.abort();await assert.rejects(work,{code:'contract_upload_unconfirmed'});
 const privateCopy=new Uint8Array(100);privateCopy.fill(100);read.resolve(privateCopy.buffer);await tick();assert.ok(privateCopy.every(b=>b===0));assert.deepEqual(f.events,[]);
});
test('large upload preserves explicit term extraction version without inventing one for legacy clients',async()=>{
 const f=fixture(),send=f.options.fetchImpl;f.options.headers['X-HOF-Contract-Term-Review']='1';
 f.options.fetchImpl=async(url,init)=>{assert.equal(init.headers['X-HOF-Contract-Term-Review'],'1');return send(url,init);};
 await api.review(f.options);
});
