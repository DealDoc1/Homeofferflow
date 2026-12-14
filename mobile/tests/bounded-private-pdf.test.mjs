import {privatePdfStream as stream} from './helpers/private-pdf-stream.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readBoundedPrivatePdf} from '../src/api/bounded-private-pdf.mjs';
import {loadRepresentationPdf} from '../src/api/representation-drafts.mjs';
import {prepareOfferPacket} from '../src/api/packet-preparation.mjs';
import {downloadPreparedOfferPdf} from '../src/api/packet-review.mjs';
import {prepareListingSigningReview,loadListingSigningReviewPdf} from '../src/api/listing-drafts.mjs';
import {listingReviewFixture} from './helpers/listing-signing-review-fixture.mjs';

const encode=text=>new TextEncoder().encode(text),owner='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
const auth=()=>({auth:{getSession:async()=>({data:{session:{access_token:'fictional',user:{id:owner}}}})}});

test('bounded stream retains identical PDF bytes and erases borrowed chunks',async()=>{
 const f=stream([encode('%PD'),encode('F-1.7\noriginal')]);
 const bytes=await readBoundedPrivatePdf(f.response,new AbortController().signal);
 assert.equal(new TextDecoder().decode(bytes),'%PDF-1.7\noriginal');assert.equal(f.cancels(),0);assert.equal(f.releases(),1);
});

test('oversized missing-length streams stop at the limit, erase chunks and cancel without reading the remainder',async()=>{
 const first=encode('%PDF-first'),overflow=encode('overflow'),later=encode('never read');
 const f=stream([first,overflow,later]);
 await assert.rejects(readBoundedPrivatePdf(f.response,new AbortController().signal,{maxBytes:12}));
 assert.equal(f.reads(),2);assert.equal(f.cancels(),1);assert.equal(f.releases(),1);assert.ok(first.every(x=>x===0)&&overflow.every(x=>x===0));assert.equal(new TextDecoder().decode(later),'never read');
});

test('aborted, excessive declared-length and non-PDF bodies are cancelled before loading',async()=>{
 for(const [aborted,headers]of [[true,{}],[false,{'Content-Length':'100'}],[false,{'Content-Type':'text/html'}]]){
  let read=0,cancel=0;const controller=new AbortController();if(aborted)controller.abort();
  await assert.rejects(readBoundedPrivatePdf({headers:new Headers({'Content-Type':'application/pdf',...headers}),body:{cancel(){cancel++;}},arrayBuffer(){read++;}},controller.signal,{maxBytes:12}));assert.equal(read,0);assert.equal(cancel,1);
 }
});

test('abort cancels an active stream and erases earlier chunks and late chunks',async()=>{
 const controller=new AbortController(),first=encode('%PDF-private'),late=encode('late'),f=stream([first,late]);let n=0;
 const reader=f.response.body.getReader();f.response.body.getReader=()=>({...reader,async read(){if(n++===1)controller.abort();return reader.read();}});
 await assert.rejects(readBoundedPrivatePdf(f.response,controller.signal));assert.ok(first.every(x=>x===0)&&late.every(x=>x===0));assert.equal(f.cancels(),1);
});

test('fallback buffers are erased after malformed, oversize or late-aborted body reads',async()=>{
 for(const scenario of ['malformed','oversize','abort']){
  const controller=new AbortController(),bytes=encode(scenario==='malformed'?'not a pdf':'%PDF-original');
  await assert.rejects(readBoundedPrivatePdf({headers:new Headers({'Content-Type':'application/pdf'}),arrayBuffer:async()=>{if(scenario==='abort')controller.abort();return bytes.buffer;}},controller.signal,{maxBytes:scenario==='oversize'?5:100}));assert.ok(bytes.every(x=>x===0));
 }
});

async function route(kind){
 let client=auth(),headers={},run;
 if(kind==='representation')run=options=>loadRepresentationPdf(client,owner,{agreementId:id,pdfKind:'draft'},options);
 if(kind==='offer'){
  headers={'X-HomeOfferFlow-Offer-Id':id,'X-HomeOfferFlow-Offer-Version':'2026-12-10T12:00:00Z','X-HomeOfferFlow-Packet-Usage':'recorded','X-HomeOfferFlow-Packet-Fingerprint':'a'.repeat(64)};
  run=options=>prepareOfferPacket(client,owner,{offerId:id,expectedLastUpdated:'2026-12-10T11:00:00Z'},options);
 }
 if(kind==='prepared-offer'){
  const version='2026-12-10T12:00:00Z',packetFingerprint='a'.repeat(64);
  headers={'X-HomeOfferFlow-Offer-Id':id,'X-HomeOfferFlow-Offer-Version':version,'X-HomeOfferFlow-Packet-Fingerprint':packetFingerprint};
  run=options=>downloadPreparedOfferPdf(client,owner,{offerId:id,expectedLastUpdated:version,packetFingerprint},options);
 }
 if(kind==='listing'){
  const f=await listingReviewFixture();client=f.client;const prepared=await prepareListingSigningReview(client,owner,f.row,{clientEmails:['seller@example.test']},f.options);
  headers={'X-HomeOfferFlow-Agreement-Id':f.row.id,'X-HomeOfferFlow-Agreement-Version':f.row.version,'X-HomeOfferFlow-Packet-Fingerprint':prepared.packetFingerprint,'X-HomeOfferFlow-Review-Fingerprint':prepared.reviewFingerprint};
  run=options=>loadListingSigningReviewPdf(client,owner,f.row,prepared,options);
 }
 return {client,headers,run};
}
for(const kind of ['representation','offer','listing','prepared-offer']){
 test(`${kind} actual PDF transport streams original bytes without regenerating or sending`,async()=>{
  const r=await route(kind),part=encode('%PDF-original packet'),f=stream([part],r.headers);let calls=0;
  const result=await r.run({fetchImpl:async()=>{calls++;return f.response;}});
  assert.equal(new TextDecoder().decode(result.bytes||result),'%PDF-original packet');assert.equal(calls,1);assert.ok(part.every(x=>x===0));
 });
 test(`${kind} final stalled ownership read erases downloaded bytes when its deadline expires`,async()=>{
  const r=await route(kind),bytes=encode('%PDF-original packet');let bodyRead=false,calls=0;
  const getSession=r.client.auth.getSession;r.client.auth.getSession=()=>bodyRead?new Promise(()=>{}):getSession();
  await assert.rejects(r.run({timeoutMs:20,fetchImpl:async()=>{calls++;return {ok:true,status:200,headers:new Headers({'Content-Type':'application/pdf',...r.headers}),arrayBuffer:async()=>{bodyRead=true;return bytes.buffer;}};}}));
  assert.equal(calls,1);assert.ok(bytes.every(x=>x===0));
 });
}

for(const kind of ['representation','offer','listing','prepared-offer'])test(`${kind} oversized chunked response aborts before any next chunk or request`,async()=>{
 const r=await route(kind),first=encode('%PDF-'),overflow=new Uint8Array(5*1024*1024),last=encode('must not be consumed');overflow.fill(65);const f=stream([first,overflow,last],r.headers);let calls=0;
 await assert.rejects(r.run({fetchImpl:async()=>{calls++;return f.response;}}));
 assert.equal(calls,1);assert.equal(f.reads(),2);assert.equal(f.cancels(),1);assert.ok(first.every(x=>x===0)&&overflow.every(x=>x===0));assert.equal(new TextDecoder().decode(last),'must not be consumed');
});


test('a synchronous owner/screen guard stops mid-stream and preserves its typed account error',async()=>{
 const first=encode('%PDF-first'),late=encode('late'),f=stream([first,late]);let checks=0;
 const changed=Object.assign(new Error('Your account changed.'),{code:'account_changed'});
 await assert.rejects(readBoundedPrivatePdf(f.response,new AbortController().signal,{check(){if(++checks===4)throw changed;}}),cause=>cause===changed);
 assert.ok(first.every(x=>x===0)&&late.every(x=>x===0));assert.equal(f.cancels(),1);
});

test('prepared-offer refuses an excessive declared length before reading its body',async()=>{
 const r=await route('prepared-offer');let reads=0,cancels=0;
 await assert.rejects(r.run({fetchImpl:async()=>({ok:true,status:200,
  headers:new Headers({'Content-Type':'application/pdf',...r.headers,'Content-Length':String(5*1024*1024+1)}),
  body:{cancel(){cancels++;}},arrayBuffer(){reads++;throw Error('must not read');}})}));
 assert.equal(reads,0);assert.equal(cancels,1);
});

test('prepared-offer clears fallback bytes when its final session belongs to another account',async()=>{
 const r=await route('prepared-offer'),bytes=encode('%PDF-original packet');let bodyRead=false;
 const getSession=r.client.auth.getSession;
 r.client.auth.getSession=()=>bodyRead?{data:{session:{access_token:'fictional',user:{id}}}}:getSession();
 await assert.rejects(r.run({fetchImpl:async()=>({ok:true,status:200,
  headers:new Headers({'Content-Type':'application/pdf',...r.headers}),
  arrayBuffer:async()=>{bodyRead=true;return bytes.buffer;}})}),{code:'account_changed'});
 assert.ok(bytes.every(x=>x===0));
});

test('prepared-offer stops a stalled stream at its deadline and clears both retained and late chunks',async()=>{
 const r=await route('prepared-offer'),first=encode('%PDF-first'),late=encode('late chunk');
 let reads=0,cancels=0,finish;
 const pending=new Promise(resolve=>finish=resolve);
 const work=r.run({timeoutMs:20,fetchImpl:async()=>({ok:true,status:200,
  headers:new Headers({'Content-Type':'application/pdf',...r.headers}),
  body:{getReader:()=>({read(){return ++reads===1?{done:false,value:first}:pending;},cancel(){cancels++;},releaseLock(){}})},
  arrayBuffer(){throw Error('unbounded read');}})});
 await assert.rejects(work,{code:'packet_review_unconfirmed'});
 assert.equal(reads,2);assert.equal(cancels,1);assert.ok(first.every(x=>x===0));
 finish({done:false,value:late});await new Promise(resolve=>setTimeout(resolve,0));
 assert.ok(late.every(x=>x===0));assert.equal(reads,2);
});

test('prepared-offer abandons a changed screen during streaming before reading later chunks',async()=>{
 const r=await route('prepared-offer'),first=encode('%PDF-first'),later=encode('never read');let current=true;
 const f=stream([first,later],r.headers),reader=f.response.body.getReader();
 f.response.body.getReader=()=>({...reader,async read(){const part=await reader.read();current=false;return part;}});
 await assert.rejects(r.run({isCurrent:()=>current,fetchImpl:async()=>f.response}),{code:'account_changed'});
 assert.equal(f.reads(),1);assert.equal(f.cancels(),1);assert.ok(first.every(x=>x===0));
 assert.equal(new TextDecoder().decode(later),'never read');
});
