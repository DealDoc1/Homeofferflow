import test from 'node:test';import assert from 'node:assert/strict';
import {createNativeConsumerRuntime} from '../src/consumer/native-consumer-runtime.mjs';
import {createNativeAmendmentRuntime} from '../src/amendment/native-amendment-runtime.mjs';
import {amendmentSigningFixture,actualAmendmentSigning as evidence} from './helpers/amendment-signing-fixture.mjs';
import {createAmendmentSigningReviewScreen} from '../src/amendment/amendment-signing-review-screen.mjs';
import {createAmendmentWorkspace} from '../src/amendment/amendment-workspace.mjs';
import {createRepresentationDocumentReviewScreen} from '../src/representation/representation-document-review-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {amendmentSessionFixture,owner} from './helpers/amendment-session-fixture.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('owned four-party review starts with blank Buyer/Seller emails and never dispatches a send',async()=>{
 const f=amendmentSigningFixture();assert.equal(await f.model.load(),true);const state=f.model.getSnapshot();assert.equal(state.phase,'contacts');assert.deepEqual(state.clientEmails,['','','','']);assert.deepEqual(state.recipients.map(r=>r.label),['Buyer 1','Buyer 2','Seller 1','Seller 2']);assert.equal(f.calls.some(c=>c.kind==='prepare'),false);assert.equal(f.model.send,undefined);f.model.dispose();
});
test('preparation verifies recipients and private PDF, isolates snapshots and erases borrowed buffers',async()=>{
 const f=amendmentSigningFixture();await f.ready();const snapshot=f.model.getSnapshot();assert.equal(snapshot.phase,'review');assert.equal(snapshot.packet.included[0],'TREC-39-11');assert.equal(snapshot.recipients.length,4);assert.ok(f.buffers.every(b=>b.every(v=>v===0)));
 snapshot.recipients[0].email='changed@example.test';snapshot.clientEmails[0]='changed@example.test';assert.notEqual(f.model.getSnapshot().recipients[0].email,'changed@example.test');f.model.dispose();
});
test('only a confirmed current PDF preview acknowledges the exact saved reference; print/share do not',async()=>{
 const f=amendmentSigningFixture();await f.ready();await f.model.open('print');await f.model.open('share');assert.equal(f.calls.filter(c=>c.kind==='ack').length,0);assert.equal(f.model.getSnapshot().viewed,false);
 assert.equal(await f.model.open('preview'),true);const ack=f.calls.find(c=>c.kind==='ack');assert.equal(ack.agreementId,evidence.agreement.id);assert.equal(ack.expectedVersion,evidence.agreement.version);assert.equal(ack.formCode,'TREC-39-11');assert.equal(f.model.getSnapshot().recoveryAcknowledged,true);assert.ok(f.calls.filter(c=>c.kind==='preview').every(c=>c.bytes.every(b=>b===0)));f.model.dispose();
});
test('preview failure or changed agreement cannot acknowledge recovery or open stale data again',async()=>{
 const f=amendmentSigningFixture({preview:async()=>({opened:false})});await f.ready();await f.model.open();assert.equal(f.model.getSnapshot().viewed,false);assert.equal(f.calls.some(c=>c.kind==='ack'),false);
 f.state.saved.answers.repairsText+=' edited';await f.model.open();assert.equal(f.model.getSnapshot().phase,'changed');assert.equal(f.model.getSnapshot().agreement,null);assert.deepEqual(f.model.getSnapshot().recipients,[]);f.model.dispose();
});
test('email changes invalidate the prepared PDF and require another exact review without creating a new amendment',async()=>{
 const f=amendmentSigningFixture();await f.ready();assert.equal(f.model.editContacts(),true);assert.equal(f.model.getSnapshot().phase,'contacts');assert.equal(await f.model.open(),false);assert.equal(f.model.getSnapshot().packet,null);assert.equal(f.model.getSnapshot().viewed,false);f.model.setClientEmail(0,'different@example.test');await f.model.prepare();assert.equal(f.model.getSnapshot().recipients[0].email,'different@example.test');f.model.dispose();
});
test('tracked/reserved amendment refuses fresh recipient preparation',async()=>{
 const f=amendmentSigningFixture();f.state.saved.deliveryReserved=true;await f.model.load();assert.equal(f.model.getSnapshot().phase,'tracked');assert.equal(f.calls.some(c=>c.kind==='recipients'),false);assert.equal(await f.model.prepare(),false);f.model.dispose();
});
test('late prepare/preview replies after account replacement or disposal cannot reveal data or acknowledge',async()=>{
 for(const mode of ['account','dispose']){
  let finish;const f=amendmentSigningFixture({loadPdf:()=>new Promise(resolve=>finish=resolve)});await f.model.load();evidence.prepared.recipients.forEach((r,i)=>f.model.setClientEmail(i,r.email));const work=f.model.prepare();await tick();if(mode==='account')f.state.current=false;else f.model.dispose();const bytes=new TextEncoder().encode('%PDF-private');finish(bytes);await work;
  assert.ok(bytes.every(b=>b===0));assert.equal(f.model.getSnapshot().agreement,null);assert.deepEqual(f.model.getSnapshot().clientEmails,[]);assert.equal(f.calls.some(c=>c.kind==='ack'),false);f.model.dispose();
 }
});
test('saved-reference acknowledgment failures preserve the same review for explicit retry',async()=>{
 let count=0;const f=amendmentSigningFixture({acknowledgeRecovery:async()=>{if(++count===1)throw Error('storage busy');}});await f.ready();await f.model.open();assert.equal(f.model.getSnapshot().viewed,true);assert.equal(f.model.getSnapshot().recoveryAcknowledged,false);assert.equal(await f.model.acknowledgeRecovery(),true);assert.equal(count,2);f.model.dispose();
});
test('native screen uses readable editable emails, original PDF output and explicit no-send wording',async()=>{
 const f=amendmentSigningFixture(),ui=listingInterviewHost({review:f.model,onBack(){}},{factory:createAmendmentSigningReviewScreen});await ui.flush();assert.match(ui.text,/does not send invitations/);const email=ui.input(`Buyer 1 signing email — ${evidence.agreement.clientNames[0]}`);assert.ok(email);assert.equal(email.props.keyboardType,'email-address');assert.equal(email.props.autoCapitalize,'none');evidence.prepared.recipients.forEach((row,i)=>f.model.setClientEmail(i,row.email));ui.render();await ui.button('Prepare amendment PDF for review').props.onPress();ui.render();assert.match(ui.text,/broker’s final acceptance area remains blank/);assert.equal(ui.button('Send to all signers'),undefined);await ui.button('Open amendment signing PDF').props.onPress();ui.render();assert.match(ui.text,/No signing request was created/);ui.unmount();
});
test('amendment workspace transitions saved-PDF review to recipient review, returns and edits the same draft',async()=>{
 const f=amendmentSessionFixture(),first=await f.interview(),saved=await first.s.save(first.model.collect());first.s.dispose();const session=f.session();let opened,disposed=0;
 const review={isCurrent:()=>true,getSnapshot:()=>({busy:false,recoveryAcknowledged:false}),dispose:()=>disposed++};const wrapper={...session,createSigningReview:(input,preview)=>{opened=input;assert.equal(typeof preview,'function');return review;}};
 const factory=options=>createAmendmentWorkspace({...options,SigningReviewScreen:'SigningReviewScreen'}),ui=representationWorkspaceHost({session:wrapper,initialAgreementId:saved.agreement.id,preview:async()=>({opened:true}),onClose(){}},{factory});for(let i=0;i<5;i++)await ui.flush();
 const doc=ui.nodes.find(n=>n.type==='DocumentReviewScreen');assert.equal(typeof doc.props.onReviewSigning,'function');await doc.props.onReviewSigning();ui.render();const signing=ui.nodes.find(n=>n.type==='SigningReviewScreen');assert.ok(signing);assert.equal(opened.agreementId,saved.agreement.id);assert.equal(opened.requestId,null);signing.props.onBack();ui.render();assert.equal(disposed,1);await ui.button('Open saved agreement').props.onPress();await ui.flush();const current=ui.nodes.find(n=>n.type==='DocumentReviewScreen');await current.props.onReviewSigning();ui.render();await ui.nodes.find(n=>n.type==='SigningReviewScreen').props.onEdit();await ui.flush();assert.ok(ui.interview());assert.equal(ui.interview().props.editingSavedAgreement,true);ui.unmount();
});
test('amendment runtime exposes isolated review but ordinary standalone sessions do not',async()=>{
 const f=amendmentSessionFixture(),s=f.session();assert.equal(typeof s.createSigningReview,'function');assert.throws(()=>s.createSigningReview({agreementId:'invalid'},async()=>({opened:true})));s.dispose();
 const ordinary=createNativeConsumerRuntime(f.config).createSession({userId:owner,isCurrent:()=>true});assert.equal(ordinary.createSigningReview,undefined);ordinary.dispose();
});
test('saved document screen offers recipient review without send wording when only the read-only hook exists',async()=>{
 let opened=0;const review={isCurrent:()=>true,subscribe:()=>()=>{},load:async()=>{},dispose(){},getSnapshot:()=>({phase:'ready',busy:false,pdfKind:'draft',agreement:{formCode:'TREC-39-11',clientNames:['QA'],canEdit:true}})};
 const ui=listingInterviewHost({review,onBack(){},onReviewSigning:()=>opened++},{factory:createRepresentationDocumentReviewScreen});await ui.flush();await ui.button('Review signing recipients').props.onPress();assert.equal(opened,1);assert.equal(ui.button('Review recipients and send'),undefined);ui.unmount();
});
test('actual amendment session, typed SDK and review model preserve exact backend PDF and ordered contacts',async()=>{
 const base=amendmentSessionFixture(),calls=[],opened=[];
 const config={...base.config,client:{auth:{getSession:async()=>({data:{session:{user:{id:evidence.userId},access_token:'fictional'}}})}},apiOptions:{fetchImpl:async(url,init)=>{
  const body=JSON.parse(init.body);calls.push(body.action);
  if(body.action==='get_native_standalone_draft')return Response.json({nativeStandaloneDraftVersion:1,agreement:evidence.agreement});
  if(body.action==='review_native_amendment_signing')return Response.json(body.clientEmails?evidence.prepared:evidence.discovery);
  if(body.action==='preview_native_amendment_signing')return new Response(Buffer.from(evidence.pdf,'base64'),{headers:{'Content-Type':'application/pdf','Content-Length':String(Buffer.from(evidence.pdf,'base64').length),...evidence.headers}});
  throw Error('Unexpected operation');
 }}};
 const session=createNativeAmendmentRuntime(config).createSession({userId:evidence.userId,isCurrent:()=>true});
 const review=session.createSigningReview({agreementId:evidence.agreement.id},async input=>{opened.push(input);assert.deepEqual(Buffer.from(input.bytes),Buffer.from(evidence.pdf,'base64'));return{opened:true};});
 assert.equal(await review.load(),true);evidence.prepared.recipients.forEach((r,i)=>review.setClientEmail(i,r.email));assert.equal(await review.prepare(),true);assert.equal(await review.open(),true);assert.equal(opened.length,1);assert.ok(opened[0].bytes.every(b=>b===0));assert.ok(calls.every(action=>['get_native_standalone_draft','review_native_amendment_signing','preview_native_amendment_signing'].includes(action)));session.dispose();assert.equal(review.getSnapshot().phase,'closed');assert.equal(review.getSnapshot().agreement,null);
});
test('duplicate preparation and an edit during native preview cannot create competing or acknowledged reviews',async()=>{
 let finish,count=0;const f=amendmentSigningFixture({loadPdf:()=>{count++;return new Promise(resolve=>finish=resolve);}});await f.model.load();evidence.prepared.recipients.forEach((r,i)=>f.model.setClientEmail(i,r.email));const first=f.model.prepare(),second=f.model.prepare();await tick();finish(new TextEncoder().encode('%PDF-fictional'));await Promise.all([first,second]);assert.equal(count,1);
 f.services.preview=async()=>{f.state.saved.answers.repairsText+=' same version edit';return{opened:true};};await f.model.open();assert.equal(f.model.getSnapshot().phase,'changed');assert.equal(f.calls.some(c=>c.kind==='ack'),false);f.model.dispose();
});
