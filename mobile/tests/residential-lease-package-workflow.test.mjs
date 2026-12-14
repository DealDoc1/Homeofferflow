import test from 'node:test';
import assert from 'node:assert/strict';
import {createConsumerInterviewModel} from '../src/consumer/consumer-interview-model.mjs';
import {projectStandaloneDraft,copyStandaloneAnswers} from '../src/api/standalone-form-drafts.mjs';
import {WEB_CONSUMER_FORMS} from '../src/consumer/web-consumer-questions.generated.mjs';
import {consumerFormFixture,owner} from './helpers/consumer-form-fixture.mjs';
import {packageFormFixture} from './helpers/package-form-fixture.mjs';
import {packageFormWorkspaceHost} from './helpers/package-form-workspace-host.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {consumerInterviewHost} from './helpers/consumer-interview-host.mjs';
import {createConsumerWorkspace} from '../src/consumer/consumer-workspace.mjs';
const values={propertyAddress:'2 Fictional QA Road',buyerOne:'QA Buyer 李',buyerTwo:'QA Buyer Two',sellerOne:'QA Seller José',sellerTwo:'QA Seller Two',
 buyerOneEmail:'buyer1@example.test',buyerTwoEmail:'buyer2@example.test',sellerOneEmail:'seller1@example.test',sellerTwoEmail:'seller2@example.test',
 leaseStatus:'assignment',deliveryChoice:'not_received',deliveryDays:'10',explanation:'QA agreed explanation',residentialLeaseReviewAcknowledgment:true};
const model=initialValues=>createConsumerInterviewModel({userId:owner,formCode:'TXR-1953',initialValues});
function fixture(){const f=consumerFormFixture();f.sources.push({id:'55555555-5555-4555-8555-555555555555',form_code:'TXR-1953',source_revision:'consumer-qa-v1',status:'approved',authorization_attested:true});return f;}
const flush=async ui=>{for(let i=0;i<5;i++)await ui.flush();};
test('residential source terms and review start without default choices',()=>{
 const m=model({});for(const key of ['leaseStatus','deliveryChoice','deliveryDays','oralLeaseNotice','explanation'])assert.equal(m.getValues()[key],'');
 assert.equal(m.getFields().find(f=>f.name==='leaseStatus').label,'Lease status');assert.equal(m.getValues().residentialLeaseReviewAcknowledgment,false);assert.throws(()=>m.collect());assert.equal(m.getSteps().length,5);m.dispose();
});
test('termination hides all assignment terms and clears previously entered delivery values',()=>{
 for(const delivery of ['received','not_received','oral_notice']){
  const m=model({...values,deliveryChoice:delivery,oralLeaseNotice:'Explicit oral QA'});m.set('leaseStatus','termination');
  for(const key of ['deliveryChoice','deliveryDays','oralLeaseNotice'])assert.equal(m.getFields().some(f=>f.name===key),false);
  assert.equal(m.validateAll(),null);const a=m.collect();assert.equal(a.deliveryChoice,'');assert.equal(a.deliveryDays,'');assert.equal(a.oralLeaseNotice,'');assert.equal(a.leaseStatus,'termination');m.dispose();
 }
});
test('all assignment delivery choices show only relevant terms and require explicit answers',()=>{
 for(const choice of ['received','not_received','oral_notice']){
  const m=model({...values,deliveryChoice:choice,oralLeaseNotice:'Explicit oral QA'});assert.equal(m.validateAll(),null);const a=m.collect();
  assert.equal(a.deliveryChoice,choice);assert.equal(a.deliveryDays,choice==='not_received'?'10':'');assert.equal(a.oralLeaseNotice,choice==='oral_notice'?'Explicit oral QA':'');
  assert.equal(m.getFields().some(f=>f.name==='deliveryDays'),choice==='not_received');assert.equal(m.getFields().some(f=>f.name==='oralLeaseNotice'),choice==='oral_notice');m.dispose();
 }
 const m=model(values);m.set('deliveryChoice','');assert.ok(m.validate('leases').deliveryChoice);m.set('deliveryChoice','oral_notice');assert.ok(m.validate('leases').oralLeaseNotice);m.dispose();
});
test('delivery days require positive bounded whole numbers and explanation keeps its source limit',()=>{
 const m=model(values);for(const days of ['','0','000','-1','1.5','1000']){m.set('deliveryDays',days);assert.ok(m.validate('leases').deliveryDays);}
 for(const days of ['1','001','999']){m.set('deliveryDays',days);assert.equal(m.validateAll(),null);}
 m.set('explanation','李'.repeat(1200));assert.equal(m.validateAll(),null);m.set('explanation','李'.repeat(1201));assert.ok(m.validate('leases').explanation);m.dispose();
});
test('every Buyer and Seller needs their own explicit signing contact',()=>{
 const m=model(values);assert.equal(m.collect().clientNames.length,4);m.set('sellerOneEmail','buyer1@example.test');assert.ok(m.validate('contacts').sellerOneEmail);
 m.set('sellerOneEmail',values.sellerOneEmail);m.set('buyerTwo','');assert.equal(m.getValues().buyerTwoEmail,'');assert.equal(m.collect().clientNames.length,3);assert.throws(()=>m.set('residentialLeaseReviewAcknowledgment','yes'));m.dispose();
});
test('saved residential projections reject inactive fields, invalid periods, choices and signer changes',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1953');const m=s.createInterview('TXR-1953');for(const [name,value]of Object.entries(values))m.set(name,value);const row=(await s.save(m.collect())).agreement;
 for(const alter of [r=>r.answers.leaseStatus='unknown',r=>r.answers.leaseStatus='termination',r=>r.answers.deliveryChoice='unknown',r=>r.answers.deliveryDays='0',
   r=>r.answers.deliveryDays='1000',r=>r.answers.oralLeaseNotice='Inactive',r=>r.answers.explanation='X'.repeat(1201),r=>r.answers.residentialLeaseReviewAcknowledgment=false,
   r=>r.clientNames.reverse(),r=>r.answers.signerEmails[1]=r.answers.signerEmails[0]]){
  const bad=structuredClone(row);alter(bad);assert.throws(()=>projectStandaloneDraft(bad,{userId:owner,agreementId:bad.id}));
 }s.dispose();
});
test('actual residential child opens in Buyer and Seller packages, reviews and returns without sending',async()=>{
 for(const transaction of ['buyer','seller']){
  const consumer=fixture(),f=packageFormFixture('TXR-1953',{consumerRuntime:consumer.runtime});f.saved.transaction=transaction;f.saved.clientInfo.parties[0].role=transaction;
  f.saved.clientInfo.parties.push({name:'QA Client Two',email:'qa2@example.test',role:transaction});
  const parent=packageFormWorkspaceHost(f);await parent.model.load();await parent.model.prepare('TXR-1953',parent.preparation().props.onPrepare);parent.render();
  const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});await flush(child);const props=child.interview().props,m=props.model;
  assert.equal(m.getValues()[transaction+'One'],'QA Client 李');assert.equal(m.getValues()[transaction+'OneEmail'],'qa@example.test');assert.equal(m.getValues().residentialLeaseReviewAcknowledgment,false);
  for(const [name,value]of Object.entries(values))if(![transaction+'One',transaction+'Two',transaction+'OneEmail',transaction+'TwoEmail','propertyAddress'].includes(name))m.set(name,value);
  const ui=consumerInterviewHost(props);for(let i=0;i<4;i++){ui.button('Continue').props.onPress();ui.render();}
  assert.match(ui.text,/Assignment and assumption/);assert.match(ui.text,/Copies due after effective date/);assert.doesNotMatch(ui.text,/Propane tanks: (Yes|No)/);
  await ui.button('Prepare document').props.onPress();ui.render();assert.ok(ui.button('Return to document package'));await ui.button('Return to document package').props.onPress();parent.render();assert.ok(parent.preparation());
  const row=[...consumer.rows.values()][0];assert.equal(row.clientNames.length,4);assert.deepEqual(row.answers[transaction+'Names'],['QA Client 李','QA Client Two']);
  assert.equal(consumer.requests.some(r=>r.body&&/send|signing/.test(r.body.action)),false);ui.unmount();child.unmount();parent.unmount();
 }
});
test('lost residential save recovers the original source and ID without another insert or private device data',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1953');const m=s.createInterview('TXR-1953');for(const [name,value]of Object.entries(values))m.set(name,value);
 f.flags.lost=true;await assert.rejects(s.save(m.collect()));s.dispose();const next=f.session(),result=await next.recover('TXR-1953');assert.equal(result.agreement.formCode,'TXR-1953');
 assert.equal(result.agreement.answers.leaseStatus,'assignment');assert.equal(f.requests.filter(r=>r.body?.action==='create_native_standalone_draft').length,1);
 for(const call of f.storageCalls.filter(r=>r.kind==='set')){assert.doesNotMatch(call.value,/@|Buyer|Seller|Road|solar/);assert.equal(call.options.keychainAccessible,'device-only');}next.dispose();
});
test('residential package binds own clients and emails and refuses an incompatible transaction',async()=>{
 const f=fixture(),p=packageFormFixture('TXR-1953',{consumerRuntime:f.runtime}),opened=await p.open();await opened.session.loadSources();await opened.session.recover('TXR-1953');const m=opened.session.createInterview('TXR-1953');
 for(const [name,value]of Object.entries(values))if(!['buyerOne','buyerTwo','buyerOneEmail','buyerTwoEmail','propertyAddress'].includes(name))m.set(name,value);
 m.set('buyerOneEmail','other@example.test');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});m.set('buyerOneEmail','qa@example.test');m.set('buyerOne','Other QA');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});
 assert.equal(f.rows.size,0);assert.equal(p.runtime.supports('TXR-1953','landlord'),false);opened.dispose();
});
