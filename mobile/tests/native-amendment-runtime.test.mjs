import test from 'node:test';
import assert from 'node:assert/strict';
import {amendmentSessionFixture,owner,requestId} from './helpers/amendment-session-fixture.mjs';
import {createNativeConsumerRuntime} from '../src/consumer/native-consumer-runtime.mjs';
import {createAmendmentWorkspace} from '../src/amendment/amendment-workspace.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
const creates=f=>f.calls.filter(x=>x.action==='create_native_standalone_draft').length,edits=f=>f.calls.filter(x=>x.action==='update_native_standalone_draft').length;

test('amendment session uses only its source, explicit recovery and device-only UUID storage, isolated from normal forms',async()=>{
 const f=amendmentSessionFixture(),s=f.session();const sources=await s.loadSources();assert.deepEqual(sources.map(x=>x.formCode),['TREC-39-11']);assert.throws(()=>s.createInterview('TREC-39-11'));
 const {model}=await f.interview(s);assert.throws(()=>s.createInterview('TXR-1506'));const saved=await s.save(model.collect());assert.equal(saved.agreement.formCode,'TREC-39-11');assert.equal(creates(f),1);assert.deepEqual([...f.values.values()],[requestId]);
 assert.ok(f.storageCalls.every(x=>['homeofferflow.amendment-create-requests','homeofferflow.amendment-delivery-requests'].includes(x.options.keychainService)&&x.options.keychainAccessible==='device-only'));assert.doesNotMatch(JSON.stringify(f.storageCalls),/José|Fictional|repairs/);
 const ordinary=createNativeConsumerRuntime(f.config).createSession({userId:owner,isCurrent:()=>true});assert.deepEqual((await ordinary.loadSources()).map(x=>x.formCode),['TXR-1506']);assert.equal((await ordinary.recover('TXR-1506')).kind,'none');assert.ok(f.storageCalls.some(x=>x.options.keychainService==='homeofferflow.consumer-create-requests'));assert.equal(f.values.size,1);ordinary.dispose();s.dispose();assert.throws(()=>model.getValues());
});

test('lost save reply and a recreated runtime recover one actual-parser-backed draft without another UUID or create',async()=>{
 const f=amendmentSessionFixture(),{s,model}=await f.interview();f.flags.lostCreate=true;await assert.rejects(s.save(model.collect()));s.dispose();
 const next=f.createRuntime().createSession({userId:owner,isCurrent:()=>true}),result=await next.recover('TREC-39-11');assert.equal(result.kind,'saved_agreement');assert.equal(f.rows.size,1);assert.equal(creates(f),1);assert.equal(f.ids(),1);assert.equal(f.values.size,1);assert.throws(()=>next.createInterview('TREC-39-11'));next.dispose();
});

test('saved amendment editing updates the same ID and recovers a lost edit reply without a replacement',async()=>{
 const f=amendmentSessionFixture(),first=await f.interview(),saved=await first.s.save(first.model.collect());first.s.dispose();
 const s=f.session(),opened=await s.openEditAgreement(saved.agreement.id);assert.equal(opened.model.isDirty(),false);opened.model.set('repairsText','Updated factual repairs — 李.');f.flags.lostEdit=true;await assert.rejects(s.save(opened.model.collect()));
 const result=await s.recover('TREC-39-11');assert.equal(result.requestId,null);assert.equal(result.agreement.id,saved.agreement.id);assert.equal(result.agreement.answers.repairsText,'Updated factual repairs — 李.');assert.equal(creates(f),1);assert.equal(edits(f),1);assert.equal(f.ids(),1);s.dispose();
});

test('source/capability failures do not create; version races and signing reservation cannot overwrite',async()=>{
 const f=amendmentSessionFixture();f.flags.capability=undefined;await assert.rejects(f.session().loadSources(),{code:'standalone_server_version'});assert.equal(f.values.size,0);f.flags.capability=1;
 const {s,model}=await f.interview();f.flags.revision='changed';await assert.rejects(s.save(model.collect()),{code:'standalone_source_changed'});assert.equal(creates(f),0);assert.equal(f.values.size,1);s.dispose();
 const g=amendmentSessionFixture(),first=await g.interview(),saved=await first.s.save(first.model.collect());first.s.dispose();const edit=g.session(),opened=await edit.openEditAgreement(saved.agreement.id);g.rows.get(saved.agreement.id).version='2026-12-10T13:00:00Z';opened.model.set('repairsText','Must not overwrite.');await assert.rejects(edit.save(opened.model.collect()),{code:'standalone_reference_conflict'});assert.notEqual(g.rows.get(saved.agreement.id).answers.repairsText,'Must not overwrite.');edit.dispose();
 g.rows.get(saved.agreement.id).deliveryReserved=true;await assert.rejects(g.session().openEditAgreement(saved.agreement.id));assert.equal(creates(g),1);
});

test('late noncancellable storage holds its shared lane across runtime recreation and never dispatches after timeout',async()=>{
 const f=amendmentSessionFixture(),s=f.createRuntime({timeoutMs:10}).createSession({userId:owner,isCurrent:()=>true}),{model}=await f.interview(s);let release;f.flags.storeGate=new Promise(r=>{release=r;});
 await assert.rejects(s.save(model.collect()),{code:'standalone_unconfirmed'});await assert.rejects(f.session().recover('TREC-39-11'),{code:'standalone_pending'});release();for(let i=0;i<3;i++)await new Promise(r=>setImmediate(r));
 assert.equal((await f.session().recover('TREC-39-11')).kind,'not_found');assert.equal(creates(f),0);assert.equal(f.ids(),1);assert.equal(f.values.size,1);s.dispose();
});

test('PDF review and Print/Share stay native; only confirmed preview acknowledges the exact recovery reference',async()=>{
 const f=amendmentSessionFixture(),{s,model}=await f.interview(),saved=await s.save(model.collect()),actions=[];
 const review=s.createDocumentReview({agreementId:saved.agreement.id,requestId:saved.requestId},async({action,bytes})=>{actions.push(action);assert.equal(bytes[0],37);return action==='preview'?{opened:true}:{dialogOpened:true};});
 assert.equal(await review.load(),true);assert.equal(f.values.size,1);assert.equal(await review.open('print'),true);assert.equal(await review.open('share'),true);assert.equal(f.values.size,1);
 assert.equal(await review.open('preview'),true);assert.equal(f.values.size,0);assert.deepEqual(actions,['print','share','preview']);assert.equal(creates(f),1);s.dispose();assert.equal(review.getSnapshot().agreement,null);
});

test('dedicated workspace opens saved amendment review and its clean editable model using the actual session',async()=>{
 const f=amendmentSessionFixture(),first=await f.interview(),saved=await first.s.save(first.model.collect());first.s.dispose();
 const s=f.session(),ui=representationWorkspaceHost({session:s,initialAgreementId:saved.agreement.id,preview:async()=>({opened:true}),onClose(){}},{factory:createAmendmentWorkspace});for(let i=0;i<5;i++)await ui.flush();
 const review=ui.nodes.find(x=>x.type==='DocumentReviewScreen');assert.ok(review);assert.equal(await review.props.review.load(),true);await review.props.onEdit();await ui.flush();const interview=ui.interview();assert.ok(interview);assert.equal(interview.props.model.formCode,'TREC-39-11');assert.equal(interview.props.model.isDirty(),false);ui.unmount();
});

test('unknown recovery cannot look absent, and tracked signing records stay read-only without losing the reference',async()=>{
 const f=amendmentSessionFixture(),first=await f.interview(),saved=await first.s.save(first.model.collect());first.s.dispose();f.flags.failRead=true;
 await assert.rejects(f.session().recover('TREC-39-11'));assert.equal(f.values.size,1);f.flags.failRead=false;Object.assign(f.rows.get(saved.agreement.id),{deliveryReserved:true,canEdit:false});
 const s=f.session();assert.equal((await s.recover('TREC-39-11')).kind,'saved_delivery');await assert.rejects(s.openEditAgreement(saved.agreement.id));assert.equal(f.values.size,1);assert.equal(creates(f),1);const delivery=s.createDeliveryReview({agreementId:saved.agreement.id},async()=>({opened:true}));assert.equal(await delivery.load(),true);assert.equal(delivery.getSnapshot().phase,'uncertain');assert.equal(f.values.size,1);assert.equal(creates(f),1);s.dispose();
});

test('stale preview and mismatched visible-source acknowledgement cannot clear the stored UUID',async()=>{
 const f=amendmentSessionFixture(),{s,model}=await f.interview(),saved=await s.save(model.collect());
 assert.deepEqual(await s.acknowledgeVisibleSource({formCode:'TREC-39-11',agreementId:'44444444-4444-4444-8444-444444444444',expectedVersion:saved.agreement.version}),{acknowledged:false});assert.equal(f.values.size,1);
 const review=s.createDocumentReview({agreementId:saved.agreement.id,requestId:saved.requestId},async()=>{f.flags.current=false;return {opened:true};});await review.load();assert.equal(await review.open('preview'),false);assert.equal(f.values.size,1);s.dispose();
});
