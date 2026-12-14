import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {projectAmendmentSigningReview,loadAmendmentSigningRecipients,prepareAmendmentSigningReview,loadConfirmedAmendmentSigningPdf,AMENDMENT_SIGNING_PDF_MAX_BYTES} from '../src/api/amendment-signing-review.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)),bridge=fileURLToPath(new URL('./helpers/amendment-signing-review-bridge.py',import.meta.url));
const clone=value=>JSON.parse(JSON.stringify(value));
const actual=(buyers=1,sellers=1)=>JSON.parse(execFileSync(process.env.HOF_PYTHON||'python3',[bridge],{cwd:root,input:JSON.stringify({buyers,sellers}),encoding:'utf8',maxBuffer:2*1024*1024,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));
const primary=actual();
const pdfHeaders=data=>({'Content-Type':'application/pdf','Content-Length':String(Buffer.from(data.pdf,'base64').length),...data.headers});
function fixture(data=primary){
 const calls=[],state={current:true,saved:clone(data.agreement),editAfterPdf:false,changedAccount:false};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:state.changedAccount?'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb':data.userId},access_token:'fictional'}}})}};
 const options={isCurrent:()=>state.current,fetchImpl:async(url,init)=>{
  assert.equal(url,'https://www.homeofferflow.com/api/admin-dashboard');const body=JSON.parse(init.body);calls.push({body,init});
  if(body.action==='get_native_standalone_draft')return Response.json({nativeStandaloneDraftVersion:1,agreement:clone(state.saved)});
  if(body.action==='review_native_amendment_signing')return Response.json(body.clientEmails?data.prepared:data.discovery);
  if(body.action==='preview_native_amendment_signing'){
   if(state.editAfterPdf)state.saved.answers.repairsText+=' changed';
   return new Response(Buffer.from(data.pdf,'base64'),{headers:pdfHeaders(data)});
  }
  throw Error('Forbidden action '+body.action);
 }};
 return{data,calls,state,client,options};
}
test('native adapter consumes actual shared Python review/render evidence across all Buyer/Seller counts and Unicode',async()=>{
 for(const [buyers,sellers]of [[1,1],[1,2],[2,1],[2,2]]){
  const data=buyers===1&&sellers===1?primary:actual(buyers,sellers),f=fixture(data);
  const discovery=await loadAmendmentSigningRecipients(f.client,data.userId,data.agreement,f.options);assert.equal(discovery.readyForDelivery,false);assert.equal(discovery.recipients.length,buyers+sellers);assert.ok(discovery.recipients.every(row=>row.email===''&&row.emailEditable&&!row.nameEditable));
  const emails=data.prepared.recipients.map(r=>r.email),prepared=await prepareAmendmentSigningReview(f.client,data.userId,data.agreement,emails,f.options);
  const pdf=await loadConfirmedAmendmentSigningPdf(f.client,data.userId,data.agreement,prepared,f.options);assert.deepEqual(Buffer.from(pdf),Buffer.from(data.pdf,'base64'));pdf.fill(0);
  assert.deepEqual(prepared.recipients.map(r=>r.label),[...Array.from({length:buyers},(_,i)=>`Buyer ${i+1}`),...Array.from({length:sellers},(_,i)=>`Seller ${i+1}`)]);assert.equal(prepared.applySigningOrder,false);
  assert.ok(f.calls.every(call=>['get_native_standalone_draft','review_native_amendment_signing','preview_native_amendment_signing'].includes(call.body.action)));
  const body=f.calls.find(call=>call.body.action==='preview_native_amendment_signing').body;assert.deepEqual(Object.keys(body).sort(),['action','nativeAmendmentSigningReviewVersion','agreementId','expectedAgreementVersion','clientEmails','confirmedPacketFingerprint'].sort());assert.equal(body.confirmedPacketFingerprint,prepared.packetFingerprint);
 }
});
test('wrong source/version/owner/form, tracked/reserved or uneditable agreement refuses before any review request',async()=>{
 for(const change of [a=>a.userId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',a=>a.formCode='TXR-1506',a=>a.documentId='tracked',a=>a.deliveryReserved=true,a=>a.canEdit=false,a=>a.status='sent']){
  const f=fixture(),a=clone(primary.agreement);change(a);await assert.rejects(loadAmendmentSigningRecipients(f.client,primary.userId,a,f.options));assert.equal(f.calls.length,0);
 }
 const f=fixture();f.state.saved.sourceRevision+=' changed';await assert.rejects(loadAmendmentSigningRecipients(f.client,primary.userId,primary.agreement,f.options));assert.equal(f.calls.filter(c=>c.body.action==='review_native_amendment_signing').length,0);
});
test('recipient or packet drift cannot masquerade as a verified amendment review',()=>{
 for(const mutate of [r=>r.recipients.push({...r.recipients[0],id:'agent'}),r=>r.recipients.reverse(),r=>r.recipients[0].label='Agent',r=>r.recipients[0].name='Different',r=>r.recipients[0].nameEditable=true,r=>r.recipients[0].emailEditable=false,r=>r.packet.included.push('TXR-1506'),r=>r.packet.pending=['notice'],r=>r.applySigningOrder=true,r=>r.agreementVersion+='changed',r=>r.packetFingerprint='bad',r=>r.nativeAmendmentSigningReviewVersion=2]){
  const value=clone(primary.prepared);mutate(value);assert.throws(()=>projectAmendmentSigningReview(value,primary.agreement,primary.userId,primary.prepared.recipients.map(r=>r.email)));
 }
});
test('missing, duplicate, malformed or extra signing contacts refuse without requesting a PDF or recipient review',async()=>{
 for(const emails of [[],['bad','qa@example.test'],['same@example.test','SAME@example.test'],['a@example.test','b@example.test','agent@example.test']]){
  const f=fixture();await assert.rejects(prepareAmendmentSigningReview(f.client,primary.userId,primary.agreement,emails,f.options));assert.equal(f.calls.length,0);
 }
 const f=fixture(),r={...primary.prepared,deliveryContacts:{clientEmails:primary.prepared.recipients.map(r=>r.email),brokerSigner:{name:'Agent',email:'qa@example.test'}}};await assert.rejects(loadConfirmedAmendmentSigningPdf(f.client,primary.userId,primary.agreement,r,f.options));assert.equal(f.calls.length,0);
});
test('discovery does not confer exact-PDF authority; changed contacts or versions refuse old prepared review',async()=>{
 const f=fixture();await assert.rejects(loadConfirmedAmendmentSigningPdf(f.client,primary.userId,primary.agreement,primary.discovery,f.options));assert.equal(f.calls.length,0);
 const r={...clone(primary.prepared),deliveryContacts:{clientEmails:primary.prepared.recipients.map(r=>r.email)}};r.deliveryContacts.clientEmails[0]='changed@example.test';await assert.rejects(loadConfirmedAmendmentSigningPdf(f.client,primary.userId,primary.agreement,r,f.options));assert.equal(f.calls.length,0);
});
test('exact PDF headers, MIME, advertised size and stream content are checked before accepting bytes',async()=>{
 for(const defect of ['id','version','fingerprint','mime','length','missing_length','truncated','header']){
  const f=fixture(),original=f.options.fetchImpl;f.options.fetchImpl=async(url,init)=>{
   if(JSON.parse(init.body).action!=='preview_native_amendment_signing')return original(url,init);
   const headers=pdfHeaders(primary);if(defect==='id')headers['X-HomeOfferFlow-Agreement-Id']='wrong';if(defect==='version')headers['X-HomeOfferFlow-Agreement-Version']='wrong';if(defect==='fingerprint')headers['X-HomeOfferFlow-Packet-Fingerprint']='0'.repeat(64);if(defect==='mime')headers['Content-Type']='text/html';if(defect==='length')headers['Content-Length']=String(AMENDMENT_SIGNING_PDF_MAX_BYTES+1);if(defect==='missing_length')delete headers['Content-Length'];if(defect==='truncated')headers['Content-Length']=String(Number(headers['Content-Length'])+1);
   return new Response(defect==='header'?'NOT-PDF':Buffer.from(primary.pdf,'base64'),{headers});
  };
  const prepared=await prepareAmendmentSigningReview(f.client,primary.userId,primary.agreement,primary.prepared.recipients.map(r=>r.email),f.options);await assert.rejects(loadConfirmedAmendmentSigningPdf(f.client,primary.userId,primary.agreement,prepared,f.options));
 }
});
test('saved edit during PDF retrieval rejects and wipes private bytes rather than returning a stale packet',async()=>{
 const f=fixture(),prepared=await prepareAmendmentSigningReview(f.client,primary.userId,primary.agreement,primary.prepared.recipients.map(r=>r.email),f.options),copy=new Uint8Array(Buffer.from(primary.pdf,'base64'));
 f.options.fetchImpl=async(url,init)=>{
  if(JSON.parse(init.body).action==='get_native_standalone_draft')return Response.json({nativeStandaloneDraftVersion:1,agreement:f.state.saved});
  f.state.saved.answers.repairsText+=' changed';return {ok:true,status:200,headers:new Headers(pdfHeaders(primary)),arrayBuffer:async()=>copy.buffer};
 };
 await assert.rejects(loadConfirmedAmendmentSigningPdf(f.client,primary.userId,primary.agreement,prepared,f.options));assert.ok(copy.every(v=>v===0));
});
test('foreign account, account replacement and timeout do not expose private data or retry requests',async()=>{
 const f=fixture();f.state.changedAccount=true;await assert.rejects(loadAmendmentSigningRecipients(f.client,primary.userId,primary.agreement,f.options),e=>e.code==='account_changed');assert.equal(f.calls.length,0);
 const late=fixture(),original=late.options.fetchImpl;late.options.fetchImpl=async(url,init)=>{const response=await original(url,init);if(JSON.parse(init.body).action==='review_native_amendment_signing')late.state.current=false;return response;};await assert.rejects(loadAmendmentSigningRecipients(late.client,primary.userId,primary.agreement,late.options),e=>e.code==='account_changed');
 const slow=fixture(),normal=slow.options.fetchImpl;let count=0;slow.options.fetchImpl=async(url,init)=>{if(JSON.parse(init.body).action==='review_native_amendment_signing'){count++;return new Promise(()=>{});}return normal(url,init);};await assert.rejects(loadAmendmentSigningRecipients(slow.client,primary.userId,primary.agreement,{...slow.options,timeoutMs:15}));assert.equal(count,1);
});
