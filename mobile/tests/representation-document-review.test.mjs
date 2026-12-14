import test from 'node:test';
import assert from 'node:assert/strict';
import {createRepresentationDocumentReview} from '../src/representation/representation-document-review.mjs';
import {projectRepresentationSource,representationDraftId} from '../src/api/representation-drafts.mjs';
import {owner,sourceId,requestId,row,uuidV5} from './helpers/representation-fixtures.mjs';
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function fixture(change={}){
 const id=representationDraftId(owner,requestId,uuidV5),events=[],source=projectRepresentationSource(row(id),{userId:owner,agreementId:id});let current=true;
 const f={id,source,events,setCurrent:value=>current=value,downloaded:[],copies:[]};
 const services={loadAgreement:async agreementId=>{events.push(['read',agreementId]);return structuredClone(source);},loadPdf:async input=>{events.push(['pdf',input]);const bytes=new TextEncoder().encode('%PDF-1.7 original document');f.downloaded.push(bytes);return bytes;},preview:async input=>{events.push(['output',input.action]);assert.equal(input.isCurrent(),true);assert.equal(new TextDecoder().decode(input.bytes),'%PDF-1.7 original document');f.copies.push(input.bytes);return input.action==='preview'?{opened:true}:{dialogOpened:true};},acknowledgeRecovery:async input=>events.push(['ack',input]),...change};
 f.services=services;f.review=createRepresentationDocumentReview({userId:owner,agreementId:id,requestId,services,isCurrent:()=>current});return f;
}
test('read-only review binds original PDF to matching before/after owned resource without automatic output or acknowledgment',async()=>{
 const f=fixture();assert.equal(f.events.length,0);assert.equal(await f.review.load(),true);const state=f.review.getSnapshot();assert.equal(state.phase,'ready');assert.equal(state.pdfKind,'draft');assert.equal(state.viewed,false);assert.equal(state.recoveryAcknowledged,false);assert.deepEqual(f.events.map(e=>e[0]),['read','pdf','read']);assert.ok(f.downloaded[0].every(b=>b===0));assert.doesNotMatch(JSON.stringify(state),/creation_fingerprint|answers|PDF-/);state.agreement.clientNames[0]='Changed';assert.equal(f.review.getSnapshot().agreement.clientNames[0],'QA Client 李');
});
test('only a confirmed native preview acknowledges recovery, after another unchanged owned read',async()=>{
 const f=fixture();await f.review.load();assert.equal(await f.review.acknowledgeRecovery(),false);assert.equal(await f.review.open(),true);assert.equal(f.review.getSnapshot().viewed,true);assert.equal(f.review.getSnapshot().recoveryAcknowledged,true);assert.equal(f.events.filter(e=>e[0]==='ack').length,1);assert.deepEqual(f.events.find(e=>e[0]==='ack')[1],{formCode:'TXR-1507',requestId});assert.ok(f.copies[0].every(b=>b===0));await f.review.open();assert.equal(f.events.filter(e=>e[0]==='ack').length,1);
});
test('print/share are explicit original-PDF actions and never mark viewed, acknowledge or claim delivery',async()=>{
 const f=fixture();await f.review.load();assert.equal(await f.review.open('print'),true);assert.match(f.review.getSnapshot().outputMessage,/confirm printing/);assert.equal(await f.review.open('share'),true);const state=f.review.getSnapshot();assert.equal(state.viewed,false);assert.equal(state.recoveryAcknowledged,false);assert.match(state.outputMessage,/Confirm any save or delivery/);assert.equal(f.events.filter(e=>e[0]==='ack').length,0);assert.ok(f.copies.every(copy=>copy.every(b=>b===0)));
});
test('resource changes during download or before an action invalidate bytes and block open/recovery acknowledgment',async()=>{
 for(const when of ['during','after']){let f;f=fixture({loadPdf:async()=>{if(when==='during')f.source.version='changed';return new TextEncoder().encode('%PDF-original');}});assert.equal(await f.review.load(),when!=='during');if(when==='after'){f.source.answers.market_area='Changed without version';assert.equal(await f.review.open(),false);}assert.equal(f.review.getSnapshot().phase,'changed');assert.equal(f.review.getSnapshot().viewed,false);assert.equal(f.events.some(e=>e[0]==='ack'||e[0]==='output'),false);}
});
test('wrong owner, ID, form, missing document and malformed PDF cannot become a ready review',async()=>{
 for(const alter of [f=>f.source.userId='other',f=>f.source.id=sourceId,f=>f.source.formCode='TXR-1101',f=>f.services.loadAgreement=async()=>null,f=>f.services.loadPdf=async()=>new TextEncoder().encode('PRIVATE')]){const f=fixture();alter(f);assert.equal(await f.review.load(),false);assert.equal(f.review.getSnapshot().phase,'error');assert.doesNotMatch(f.review.getSnapshot().error,/PRIVATE/);assert.equal(await f.review.open(),false);}
});
test('pending signing records have no unsigned PDF action; completed records use existing completed-PDF read',async()=>{
 const f=fixture();f.source.status='sent';f.source.documentId='provider-id';assert.equal(await f.review.load(),true);assert.equal(f.review.getSnapshot().phase,'tracked');assert.equal(f.events.some(e=>e[0]==='pdf'),false);assert.equal(await f.review.open(),false);f.source.status='signed';f.source.signingStatus='completed';assert.equal(await f.review.load(),true);assert.equal(f.review.getSnapshot().pdfKind,'completed');assert.equal(f.events.find(e=>e[0]==='pdf')[1].pdfKind,'completed');
});
test('cancelled viewer and failed acknowledgment retain recovery; retry confirms without recreating or sending',async()=>{
 let opens=0,acks=0;const f=fixture({preview:async()=>{if(++opens===1)throw Error('PRIVATE');return {opened:true};},acknowledgeRecovery:async()=>{if(++acks===1)throw Error('PRIVATE');}});await f.review.load();assert.equal(await f.review.open(),false);assert.equal(f.review.getSnapshot().viewed,false);assert.equal(acks,0);assert.equal(await f.review.open(),true);assert.equal(f.review.getSnapshot().viewed,true);assert.equal(f.review.getSnapshot().recoveryAcknowledged,false);assert.match(f.review.getSnapshot().error,/recovery reference/);assert.equal(await f.review.acknowledgeRecovery(),true);assert.equal(f.review.getSnapshot().recoveryAcknowledged,true);assert.equal(acks,2);
});
test('disposal/account change zero late PDF bytes and suppress late preview acknowledgment; duplicate actions are locked',async()=>{
 const pdf=gate(),f=fixture({loadPdf:()=>pdf.promise}),work=f.review.load();await new Promise(r=>setImmediate(r));f.review.dispose();const bytes=new TextEncoder().encode('%PDF-private');pdf.resolve(bytes);assert.equal(await work,false);assert.ok(bytes.every(b=>b===0));assert.equal(f.review.getSnapshot().agreement,null);
 const viewer=gate(),g=fixture({preview:()=>viewer.promise});await g.review.load();const pending=g.review.open();await new Promise(r=>setImmediate(r));assert.equal(await g.review.open('print'),false);g.setCurrent(false);viewer.resolve({opened:true});assert.equal(await pending,false);assert.equal(g.events.some(e=>e[0]==='ack'),false);
});
