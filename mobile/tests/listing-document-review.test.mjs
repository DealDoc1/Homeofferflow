import test from 'node:test';
import assert from 'node:assert/strict';
import {listingSaveFixture,owner,sourceId} from './helpers/listing-save-fixture.mjs';
import {loadListingPdf} from '../src/api/listing-drafts.mjs';
import {createListingDocumentReview} from '../src/listing/listing-document-review.mjs';
import {documentReviewHost} from './helpers/document-review-host.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const gate=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
async function fixture(code='TXR-1101',options={}){
 const f=listingSaveFixture(),session=f.session(options),model=await f.interview(session,code),saved=await session.save(model.collect()),outputs=[];
 const preview=async input=>{outputs.push(input);assert.equal(input.isCurrent(),true);assert.equal(new TextDecoder().decode(input.bytes),'%PDF-1.7 fictional original listing bytes');return input.action==='preview'?{opened:true}:{dialogOpened:true};};
 const review=session.createDocumentReview({agreementId:saved.agreement.id},preview);
 return {...f,session,saved,outputs,review,preview,row:f.rows.get(saved.agreement.id)};
}
test('both listing forms load owned draft PDFs and expose explicit native preview, print and share without sending or clearing recovery',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){
  const f=await fixture(code),before=f.requests.length;
  assert.equal(await f.review.load(),true);assert.equal(f.outputs.length,0);
  assert.deepEqual(f.requests.slice(before).map(r=>new URL(r.url).searchParams.get('scope')||'pdf'),['native_listing_draft','pdf','native_listing_draft']);
  assert.equal(f.review.getSnapshot().phase,'ready');assert.equal(f.review.getSnapshot().pdfKind,'draft');
  const copy=f.review.getSnapshot();copy.agreement.clientNames[0]='Wrong';assert.notEqual(f.review.getSnapshot().agreement.clientNames[0],'Wrong');assert.doesNotMatch(JSON.stringify(copy),/creationFingerprint|answers|PDF-1/);
  for(const action of ['print','share','preview'])assert.equal(await f.review.open(action),true);
  assert.deepEqual(f.outputs.map(o=>o.action),['print','share','preview']);assert.ok(f.outputs.every(o=>o.bytes.every(b=>b===0)));
  assert.equal(f.values.size,1);assert.equal(f.storageCalls.some(c=>c.method==='remove'),false);assert.equal(f.requests.filter(r=>r.init.method==='POST').length,1);
  f.session.dispose();assert.equal(f.review.getSnapshot().agreement,null);assert.equal(f.values.size,1);
 }
});
test('pending signing never substitutes an unsigned draft; completed listings use only the existing completed download action',async()=>{
 const f=await fixture();f.row.status='sent';f.row.signingStatus='sent';f.row.documentId='qa-existing';
 assert.equal(await f.review.load(),true);assert.equal(f.review.getSnapshot().phase,'tracked');assert.equal(await f.review.open('print'),false);assert.equal(f.requests.some(r=>new URL(r.url).searchParams.has('preview_agreement')),false);
 f.row.status='signed';f.row.signingStatus='completed';assert.equal(await f.review.load(),true);assert.equal(f.review.getSnapshot().pdfKind,'completed');assert.equal(await f.review.open('print'),true);
 assert.equal(f.requests.filter(r=>r.body?.action==='download_completed_pdf').length,1);assert.equal(f.requests.filter(r=>r.body?.action==='create_native_listing_draft').length,1);assert.equal(f.requests.some(r=>/send|prepare/.test(r.body?.action||'')),false);
 assert.equal(f.review.getSnapshot().viewed,false);assert.match(f.review.getSnapshot().outputMessage,/confirm printing/);assert.equal(f.values.size,1);
});
test('edits and source/version changes invalidate retained bytes before printing',async()=>{
 for(const edit of [row=>{row.answers.listing_price='Changed';},row=>{row.version='2026-12-09T12:00:00Z';},row=>{row.sourceId='77777777-7777-4777-8777-777777777777';},row=>{row.creationFingerprint='0'.repeat(64);}]){
  const f=await fixture();await f.review.load();edit(f.row);assert.equal(await f.review.open('print'),false);assert.equal(f.review.getSnapshot().phase,'changed');assert.equal(f.outputs.length,0);assert.equal(f.values.size,1);
 }
});
test('foreign resources, nonlisting forms and bad PDF responses never become printable',async()=>{
 for(const alter of [f=>{f.row.userId=sourceId;},f=>{f.row.formCode='TXR-1507';},f=>{f.flags.pdfContentType='text/html';},f=>{f.flags.pdfBytes=new TextEncoder().encode('PRIVATE diagnostic');}]){
  const f=await fixture();alter(f);assert.equal(await f.review.load(),false);assert.equal(f.review.getSnapshot().phase,'error');assert.doesNotMatch(f.review.getSnapshot().error,/PRIVATE/);assert.equal(await f.review.open('print'),false);assert.equal(f.outputs.length,0);
 }
});
test('PDF transport stays on owned routes and returns safe typed errors without exposing service diagnostics',async()=>{
 const f=await fixture();await assert.rejects(loadListingPdf(f.client,owner,{agreementId:f.saved.agreement.id,pdfKind:'source'},f.apiOptions),{code:'listing_unconfirmed'});
 f.flags.pdfContentType='text/html';await assert.rejects(loadListingPdf(f.client,owner,{agreementId:f.saved.agreement.id,pdfKind:'draft'},f.apiOptions),{code:'listing_unconfirmed'});
 f.setOwner(sourceId);await assert.rejects(loadListingPdf(f.client,owner,{agreementId:f.saved.agreement.id,pdfKind:'draft'},f.apiOptions),{code:'account_changed'});
});
test('closing or changing accounts during PDF/output work suppresses late output, clears copies and retains the durable request',async()=>{
 const f=await fixture(),download=gate();f.flags.pdfGate=download.promise;const work=f.review.load();await tick();f.session.dispose();download.resolve();assert.equal(await work,false);assert.equal(f.outputs.length,0);assert.equal(f.values.size,1);assert.equal(f.review.getSnapshot().phase,'closed');
 let current=true;const g=await fixture('TXR-1102',{isCurrent:()=>current}),viewer=gate();let output;
 const review=g.session.createDocumentReview({agreementId:g.saved.agreement.id},input=>{output=input;return viewer.promise;});await review.load();const opening=review.open();await tick();assert.equal(await review.open('print'),false);current=false;viewer.resolve({opened:true});assert.equal(await opening,false);assert.ok(output.bytes.every(b=>b===0));assert.equal(g.values.size,1);assert.equal(g.storageCalls.some(c=>c.method==='remove'),false);
});
test('listing allowlist cannot be overridden and unbound review does not clear a request',async()=>{
 const f=await fixture(),review=createListingDocumentReview({userId:owner,agreementId:f.saved.agreement.id,formCodes:['TXR-1507'],maxPdfBytes:10000000,isCurrent:()=>true,services:{loadAgreement:async()=>({...f.row,formCode:'TXR-1507'}),loadPdf:async()=>{throw Error('Must not load');},preview:f.preview,acknowledgeRecovery:()=>{throw Error('Must not clear');}}});
 assert.equal(await review.load(),false);assert.equal(await review.acknowledgeRecovery(),true);assert.equal(f.values.size,1);assert.equal(f.outputs.length,0);
});
test('actual native review screen offers labeled listing print actions without send or recovery-clear buttons',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){
  const f=await fixture(code),ui=documentReviewHost(f.review);await ui.flush();assert.match(ui.text,new RegExp(code));assert.ok(ui.button('Open agreement PDF'));assert.ok(ui.button('Print unsigned agreement'));assert.equal(ui.button('Review recipients and send'),undefined);
  await ui.button('Print unsigned agreement').props.onPress();ui.render();assert.match(ui.text,/confirm printing/);assert.equal(ui.button('Confirm recovered agreement'),undefined);assert.equal(f.values.size,1);
  await ui.button('Open agreement PDF').props.onPress();ui.render();assert.equal(ui.button('Confirm recovered agreement'),undefined);assert.equal(f.storageCalls.some(c=>c.method==='remove'),false);
  f.row.status='signed';f.row.signingStatus='completed';f.row.documentId='qa-existing';await ui.button('Refresh saved agreement').props.onPress();ui.render();assert.ok(ui.button('Print signed agreement'));assert.equal(ui.button('Print unsigned agreement'),undefined);
  ui.unmount();await Promise.resolve();assert.equal(f.review.getSnapshot().phase,'closed');
 }
});
