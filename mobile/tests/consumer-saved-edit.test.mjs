import test from 'node:test';
import assert from 'node:assert/strict';
import {consumerFormFixture,owner} from './helpers/consumer-form-fixture.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {createConsumerWorkspace} from '../src/consumer/consumer-workspace.mjs';
const count=(f,kind)=>f.requests.filter(r=>r.body?.action===kind).length;
async function saved(){const f=consumerFormFixture(),session=f.session(),model=await f.interview(session);const result=await session.save(model.collect());session.dispose();return {f,id:result.agreement.id,before:result.agreement};}

test('editing saves the same owned form and preserves source, creation identity and device reference',async()=>{
 const {f,id,before}=await saved(),session=f.session(),opened=await session.openEditAgreement(id);
 assert.equal(opened.model.isDirty(),false);assert.equal(opened.model.getValues().consumerOne,before.clientNames[0]);
 opened.model.set('additionalNotice','Updated confirmed QA notice');assert.equal(opened.model.isDirty(),true);
 const result=await session.save(opened.model.collect());assert.equal(result.kind,'saved_agreement');assert.equal(result.requestId,null);assert.equal(result.agreement.id,id);assert.equal(result.agreement.sourceId,before.sourceId);assert.equal(result.agreement.creationFingerprint,before.creationFingerprint);assert.equal(result.agreement.answers.additionalNotice,'Updated confirmed QA notice');
 assert.equal(count(f,'create_native_standalone_draft'),1);assert.equal(count(f,'update_native_standalone_draft'),1);assert.equal(f.ids(),1);assert.equal(f.rows.size,1);assert.equal(f.values.size,1);
 await assert.rejects(session.save(opened.model.collect()));session.dispose();assert.throws(()=>opened.model.collect());
});
test('lost edit reply recovers the same ID and current saved terms without retry or new UUID',async()=>{
 const {f,id}=await saved(),session=f.session(),opened=await session.openEditAgreement(id);opened.model.set('additionalNotice','Persisted despite lost reply');f.flags.lost=true;
 await assert.rejects(session.save(opened.model.collect()));const result=await session.recover('TXR-1506');assert.equal(result.agreement.id,id);assert.equal(result.agreement.answers.additionalNotice,'Persisted despite lost reply');assert.equal(result.requestId,null);assert.equal(count(f,'update_native_standalone_draft'),1);assert.equal(count(f,'create_native_standalone_draft'),1);assert.equal(f.ids(),1);
});
test('signing state, reserved delivery, changed source and account switches cannot open edits',async()=>{
 for(const kind of ['sent','reserved','source','account']){const {f,id}=await saved(),row=f.rows.get(id);if(kind==='sent'){row.status='sent';row.documentId='provider';}if(kind==='reserved')row.deliveryReserved=true;if(kind==='source')f.sources[0].source_revision='changed';if(kind==='account')f.setOwner('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');await assert.rejects(f.session().openEditAgreement(id));assert.equal(count(f,'update_native_standalone_draft'),0);assert.equal(f.ids(),1);}
});
test('version race after opening never updates the stale record or creates a replacement',async()=>{
 const {f,id}=await saved(),session=f.session(),opened=await session.openEditAgreement(id);opened.model.set('additionalNotice','Do not overwrite concurrent edit');f.rows.get(id).version='2026-12-10T19:00:00Z';
 await assert.rejects(session.save(opened.model.collect()),{code:'standalone_reference_conflict'});assert.notEqual(f.rows.get(id).answers.additionalNotice,'Do not overwrite concurrent edit');assert.equal(f.rows.size,1);assert.equal(f.ids(),1);
});
test('native saved document review is read-only, includes private original PDF output and owns disposal',async()=>{
 const {f,id}=await saved(),session=f.session(),actions=[];const review=session.createDocumentReview({agreementId:id},async({bytes,action})=>{actions.push(action);assert.equal(bytes[0],37);return action==='preview'?{opened:true}:{dialogOpened:true};});
 assert.equal(await review.load(),true);assert.equal(review.getSnapshot().agreement.canEdit,true);await review.open('print');await review.open('share');assert.deepEqual(actions,['print','share']);assert.equal(count(f,'update_native_standalone_draft'),0);session.dispose();assert.equal(review.isCurrent(),false);assert.equal(review.getSnapshot().agreement,null);
});
test('saved-guided workspace reaches the actual hydrated interview and returns the same saved record',async()=>{
 const {f,id}=await saved(),session=f.session();const ui=representationWorkspaceHost({session,initialAgreementId:id,preview:async()=>({opened:true}),onClose:()=>{}},{factory:createConsumerWorkspace});
 for(let i=0;i<5;i++)await ui.flush();const review=ui.nodes.find(n=>n.type==='DocumentReviewScreen');assert.ok(review);await review.props.review.load();assert.equal(review.props.review.getSnapshot().agreement.canEdit,true);
 await review.props.onEdit();await ui.flush();const interview=ui.interview();assert.ok(interview);assert.equal(interview.props.editingSavedAgreement,true);assert.equal(interview.props.model.isDirty(),false);interview.props.model.set('additionalNotice','Workspace edited QA notice');const receipt=await interview.props.onSave(interview.props.model.collect());assert.equal(receipt.agreement.id,id);assert.equal(receipt.requestId,null);assert.equal(f.rows.size,1);ui.unmount();
});

test('four-party saved addenda review uses all clients without relaxing representation limits',async()=>{
 const {createStandaloneDocumentReview}=await import('../src/data/standalone-document-review.mjs');
 const {STANDALONE_FORM_CODES}=await import('../src/api/standalone-form-drafts.mjs');
 const id='22222222-2222-4222-8222-222222222222';const row={id,userId:owner,formCode:'TXR-1905',sourceId:'44444444-4444-4444-8444-444444444444',sourceRevision:'qa',clientNames:['QA Buyer One','QA Buyer Two','QA Seller One','QA Seller Two'],answers:{},status:'draft',signingStatus:null,documentId:null,version:'2026-12-10T20:00:00Z',canEdit:true};
 const services={loadAgreement:async()=>structuredClone(row),loadPdf:async()=>new TextEncoder().encode('%PDF-four-party'),preview:async()=>({opened:true})};
 const review=createStandaloneDocumentReview({userId:owner,agreementId:id,formCodes:STANDALONE_FORM_CODES,maxPdfBytes:500,maxClientNames:4,isCurrent:()=>true,services});assert.equal(await review.load(),true);assert.equal(review.getSnapshot().agreement.clientNames.length,4);
 const bounded=createStandaloneDocumentReview({userId:owner,agreementId:id,formCodes:STANDALONE_FORM_CODES,maxPdfBytes:500,isCurrent:()=>true,services});assert.equal(await bounded.load(),false);review.dispose();bounded.dispose();
});
