import test from 'node:test';
import assert from 'node:assert/strict';
import {downloadDisclosureDraftPdf,downloadCompletedDisclosurePdf,DISCLOSURE_DRAFT_PDF_MAX_BYTES} from '../src/api/disclosure-draft-pdf.mjs';
import {disclosureRuntimeFixture,owner,id} from './helpers/disclosure-runtime-fixture.mjs';
const source=new TextEncoder().encode('%PDF-1.7\nfictional-original-byte-stream\n%%EOF');
async function fixture(completed=false){
 const f=disclosureRuntimeFixture(),seed=await f.open();await seed.s.save(seed.model.collect());seed.s.dispose();
 if(completed)Object.assign(f.records.get(id),{status:'signed',editable:false});
 const expected=structuredClone(f.records.get(id)),requests=[];let reads=0;
 const flags={type:'application/pdf',length:String(source.length),status:200,current:true,stream:true};
 const fetchImpl=async(url,init)=>{
  requests.push({url,init});if(init.method==='POST'&&new URL(url).pathname!=='/api/signwell-status'){reads++;return f.config.apiOptions.fetchImpl(url,init);}
  assert.equal(new URL(url).origin,'https://www.homeofferflow.com');if(completed){assert.equal(new URL(url).pathname,'/api/signwell-status');assert.deepEqual(JSON.parse(init.body),{sellerDisclosureId:id,action:'download_completed_pdf'});assert.equal(init.method,'POST');}else assert.equal(new URL(url).searchParams.get('preview_seller_disclosure'),id);assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.equal(init.headers.Accept,'application/pdf');
  flags.onPdf?.();const response=new Response(new Uint8Array(source),{status:flags.status,headers:{'content-type':flags.type,'content-length':flags.length}});
  return flags.stream?response:{...response,ok:response.ok,status:response.status,headers:response.headers,arrayBuffer:()=>response.arrayBuffer()};
 };
 const run=(options={})=>(completed?downloadCompletedDisclosurePdf:downloadDisclosureDraftPdf)(f.client,owner,expected,{fetchImpl,isCurrent:()=>flags.current,...options});
 return{...f,expected,flags,requests,run,reads:()=>reads};
}
test('exact original PDF bytes are bracketed by two same-version owned reads with no creation or send',async()=>{
 for(const stream of [true,false]){const f=await fixture();f.flags.stream=stream;const bytes=await f.run();assert.deepEqual(bytes,source);assert.equal(f.reads(),2);assert.equal(f.requests.filter(r=>r.init.method==='GET').length,1);assert.equal(f.creates(),1);assert.equal(f.calls.some(b=>/send|sign|attest/.test(b?.action||'')),false);}
});
test('stale view, signed/read-only state or foreign record cannot load a draft PDF',async()=>{
 for(const change of [{version:'2026-12-10T20:00:00Z'},{status:'signed',editable:false},{editable:false},{userId:'44444444-4444-4444-8444-444444444444'}]){
  const f=await fixture();Object.assign(f.expected,change);await assert.rejects(f.run());assert.equal(f.requests.some(r=>r.init.method==='GET'),false);
 }
});
test('a changed record while rendering rejects the bytes instead of showing another saved version',async()=>{
 const f=await fixture();f.flags.onPdf=()=>{f.records.get(id).version='2026-12-10T20:00:00Z';};await assert.rejects(f.run(),{code:'disclosure_pdf_unconfirmed'});assert.equal(f.reads(),2);
});
test('response type, declared length, empty and oversized bodies fail closed',async()=>{
 for(const change of [{type:'text/html'},{length:'0'},{length:'NaN'},{length:String(source.length+1)},{length:String(source.length-1)},{length:String(DISCLOSURE_DRAFT_PDF_MAX_BYTES+1)},{status:403}]){
  const f=await fixture();Object.assign(f.flags,change);await assert.rejects(f.run(),{code:'disclosure_pdf_unconfirmed'});
 }
});
test('account changes while the PDF loads cannot return private bytes',async()=>{
 const f=await fixture();f.flags.onPdf=()=>{f.flags.current=false;};await assert.rejects(f.run(),{code:'account_changed'});assert.equal(f.reads(),1);
});
test('bounded deadline cancels an outstanding transport without restarting the renderer',async()=>{
 const f=await fixture();let requests=0;await assert.rejects(f.run({timeoutMs:5,fetchImpl:async(url,init)=>{if(init.method==='POST')return f.config.apiOptions.fetchImpl(url,init);requests++;return new Promise(()=>{});}}),{code:'disclosure_pdf_unconfirmed'});assert.equal(requests,1);
});

test('completed disclosure reads the exact owned signed copy using only the existing completed-PDF action',async()=>{
 const f=await fixture(true),bytes=await f.run();assert.deepEqual(bytes,source);assert.equal(f.reads(),2);
 const downloads=f.requests.filter(r=>new URL(r.url).pathname==='/api/signwell-status');assert.equal(downloads.length,1);assert.deepEqual(JSON.parse(downloads[0].init.body),{sellerDisclosureId:id,action:'download_completed_pdf'});assert.equal(f.creates(),1);
});
test('pending/draft/read-only unsigned and foreign states cannot request a completed PDF',async()=>{
 for(const change of [{status:'draft',editable:true},{status:'sent'},{status:'ready_for_review'},{status:'void'},{userId:'44444444-4444-4444-8444-444444444444'}]){
  const f=await fixture(true);Object.assign(f.expected,change);await assert.rejects(f.run());assert.equal(f.requests.length,0);
 }
});
test('provider completion refusal or changed saved state cannot open a completed copy',async()=>{
 const f=await fixture(true);f.flags.status=400;await assert.rejects(f.run(),{code:'disclosure_pdf_unconfirmed'});assert.equal(f.reads(),1);
 const g=await fixture(true);g.flags.onPdf=()=>{g.records.get(id).version='2026-12-10T20:00:00Z';};await assert.rejects(g.run(),{code:'disclosure_pdf_unconfirmed'});assert.equal(g.reads(),2);
});

for(const completed of [false,true])test(`${completed?'completed':'draft'} disclosure erases the very chunk exceeding declared length and cancels the stream`,async()=>{
 const f=await fixture(completed),first=new TextEncoder().encode('%PDF-'),oversize=new TextEncoder().encode('overflow');let reads=0,cancels=0;
 const response={ok:true,status:200,headers:new Headers({'Content-Type':'application/pdf','Content-Length':'8'}),body:{getReader:()=>({async read(){return {done:false,value:reads++===0?first:oversize};},cancel(){cancels++;},releaseLock(){}})}};
 await assert.rejects(f.run({fetchImpl:async(url,init)=>new URL(url).pathname==='/api/signwell-status'||init.method==='GET'?response:f.config.apiOptions.fetchImpl(url,init)}));
 assert.equal(reads,2);assert.equal(cancels,1);assert.ok(first.every(x=>x===0)&&oversize.every(x=>x===0));assert.equal(f.creates(),1);
});
