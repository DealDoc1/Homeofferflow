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
 buyerOneEmail:'buyer1@example.test',buyerTwoEmail:'buyer2@example.test',sellerOneEmail:'seller1@example.test',sellerTwoEmail:'seller2@example.test',appraisalChoice:'additional_right',partialValue:'',additionalDays:'10',additionalValue:'400,000.00',appraisalReviewAcknowledgment:true};
const model=initialValues=>createConsumerInterviewModel({userId:owner,formCode:'TXR-1948',initialValues});
function fixture(){const f=consumerFormFixture();f.sources.push({id:'55555555-5555-4555-8555-555555555555',form_code:'TXR-1948',source_revision:'consumer-qa-v1',status:'approved',authorization_attested:true});return f;}
const flush=async ui=>{for(let i=0;i<5;i++)await ui.flush();};
test('canonical appraisal interview has three explicit choices, conditional values and unchecked review',()=>{
 const m=model({});assert.equal(m.getValues().appraisalChoice,'');assert.equal(m.getValues().appraisalReviewAcknowledgment,false);
 assert.deepEqual(WEB_CONSUMER_FORMS['TXR-1948'].fields.find(f=>f.name==='appraisalChoice').options.map(o=>o.value),['waiver','partial_waiver','additional_right']);
 assert.equal(m.getFields().some(f=>['partialValue','additionalDays','additionalValue'].includes(f.name)),false);assert.ok(m.validateAll());assert.throws(()=>m.collect());m.dispose();
});
test('all appraisal branches expose only relevant questions and collect only the chosen terms',()=>{
 const m=model(values);assert.equal(m.validateAll(),null);assert.equal(m.collect().additionalValue,'400000.00');assert.equal(m.collect().partialValue,'');
 m.set('partialValue','350,000.50');m.set('appraisalChoice','partial_waiver');assert.deepEqual(m.getFields().filter(f=>['partialValue','additionalDays','additionalValue'].includes(f.name)).map(f=>f.name),['partialValue']);
 assert.equal(m.collect().partialValue,'350000.50');assert.equal(m.collect().additionalValue,'');assert.equal(m.collect().additionalDays,'');
 m.set('appraisalChoice','waiver');assert.equal(m.getFields().some(f=>['partialValue','additionalDays','additionalValue'].includes(f.name)),false);assert.equal(m.collect().partialValue,'');assert.equal(m.collect().additionalDays,'');
 m.set('appraisalChoice','unknown');assert.ok(m.validate('appraisal').appraisalChoice);m.dispose();
});
test('appraisal amounts and positive whole days match the shared validator without choosing financial terms',()=>{
 const m=model(values);for(const value of ['','0','-1','1.5','1000','words']){m.set('additionalDays',value);assert.ok(m.validate('appraisal').additionalDays);}
 for(const value of ['1','001','999']){m.set('additionalDays',value);assert.equal(m.validateAll(),null);}
 for(const value of ['','-1','$400000','1.234','1000000000']){m.set('additionalValue',value);assert.ok(m.validate('appraisal').additionalValue);}
 for(const value of ['0','400,000.99','999999999.99']){m.set('additionalValue',value);assert.equal(m.validateAll(),null);}
 m.set('appraisalChoice','partial_waiver');assert.ok(m.validate('appraisal').partialValue);m.set('partialValue','300000');assert.equal(m.validateAll(),null);m.dispose();
});
test('appraisal parties and contacts remain explicit, unique and in Buyer-then-Seller order',()=>{
 const m=model(values);assert.equal(m.collect().clientNames.length,4);assert.deepEqual(m.collect().signerEmails,['buyer1@example.test','buyer2@example.test','seller1@example.test','seller2@example.test']);
 m.set('sellerOne','QA Buyer 李');assert.ok(m.validate('parties').sellerOne);m.set('sellerOne',values.sellerOne);m.set('sellerOneEmail','buyer1@example.test');assert.ok(m.validate('contacts').sellerOneEmail);
 assert.throws(()=>m.set('appraisalReviewAcknowledgment','true'));m.set('buyerTwo','');assert.equal(m.getValues().buyerTwoEmail,'');assert.equal(m.getFields().some(f=>f.name==='buyerTwoEmail'),false);m.dispose();
});
test('actual Buyer/Seller package child saves all appraisal branches and returns to native preparation without sending',async()=>{
 for(const transaction of ['buyer','seller'])for(const choice of ['waiver','partial_waiver','additional_right']){
  const consumer=fixture(),f=packageFormFixture('TXR-1948',{consumerRuntime:consumer.runtime});f.saved.transaction=transaction;f.saved.clientInfo.parties[0].role=transaction;
  f.saved.clientInfo.parties.push({name:'QA Client Two',email:'qa2@example.test',role:transaction});const parent=packageFormWorkspaceHost(f);await parent.model.load();await parent.model.prepare('TXR-1948',parent.preparation().props.onPrepare);parent.render();
  const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});await flush(child);const props=child.interview().props,m=props.model;
  assert.equal(m.getValues()[transaction+'One'],'QA Client 李');assert.equal(m.getValues()[transaction+'OneEmail'],'qa@example.test');assert.equal(m.getValues()[transaction==='buyer'?'sellerOne':'buyerOne'],'');assert.equal(m.getValues().appraisalReviewAcknowledgment,false);
  for(const [name,value]of Object.entries(values))if(![transaction+'One',transaction+'Two',transaction+'OneEmail',transaction+'TwoEmail','propertyAddress'].includes(name))m.set(name,value);
  m.set('appraisalChoice',choice);if(choice==='partial_waiver')m.set('partialValue','350000');
  const form=consumerInterviewHost(props);for(let i=0;i<4;i++){form.button('Continue').props.onPress();form.render();}
  await form.button('Prepare document').props.onPress();form.render();assert.ok(form.button('Return to document package'));await form.button('Return to document package').props.onPress();parent.render();assert.ok(parent.preparation());
  const row=[...consumer.rows.values()][0];assert.equal(row.clientNames.length,4);assert.equal(row.answers.appraisalChoice,choice);assert.deepEqual(row.answers[transaction+'Names'],['QA Client 李','QA Client Two']);
  assert.equal(consumer.requests.some(r=>r.body&&/send|signing/.test(r.body.action)),false);form.unmount();child.unmount();parent.unmount();
 }
});
test('uncertain appraisal save recovers the same reference once; stored device data contains no terms or contacts',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1948');const m=s.createInterview('TXR-1948');for(const [name,value]of Object.entries(values))m.set(name,value);
 f.flags.lost=true;await assert.rejects(s.save(m.collect()));s.dispose();const next=f.session(),result=await next.recover('TXR-1948');assert.equal(result.agreement.formCode,'TXR-1948');assert.equal(result.agreement.clientNames.length,4);assert.equal(f.requests.filter(r=>r.body?.action==='create_native_standalone_draft').length,1);
 for(const call of f.storageCalls.filter(r=>r.kind==='set')){assert.doesNotMatch(call.value,/@|Buyer|Seller|Road|400000/);assert.equal(call.options.keychainAccessible,'device-only');}next.dispose();
});
test('saved appraisal projection rejects mutated parties, contacts, inactive fields and unknown choices',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1948');const m=s.createInterview('TXR-1948');for(const [name,value]of Object.entries(values))m.set(name,value);const row=(await s.save(m.collect())).agreement;
 for(const alter of [r=>r.clientNames.reverse(),r=>r.answers.appraisalChoice='unknown',r=>r.answers.partialValue='500000',r=>r.answers.additionalDays='0',r=>r.answers.additionalValue='bad',r=>r.answers.signerEmails[1]=r.answers.signerEmails[0],r=>r.answers.appraisalReviewAcknowledgment=false]){
  const bad=structuredClone(row);alter(bad);assert.throws(()=>projectStandaloneDraft(bad,{userId:owner,agreementId:bad.id}));
 }s.dispose();
});
test('appraisal package preflight refuses changed own-client names/emails without an uncertain-save lock',async()=>{
 const f=fixture(),p=packageFormFixture('TXR-1948',{consumerRuntime:f.runtime}),opened=await p.open();await opened.session.loadSources();await opened.session.recover('TXR-1948');const m=opened.session.createInterview('TXR-1948');
 for(const [name,value]of Object.entries(values))if(!['buyerOne','buyerTwo','buyerOneEmail','buyerTwoEmail','propertyAddress'].includes(name))m.set(name,value);
 m.set('buyerOneEmail','other@example.test');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});m.set('buyerOneEmail','qa@example.test');m.set('buyerOne','Other QA');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});
 assert.equal(f.rows.size,0);assert.equal(p.runtime.supports('TXR-1948','tenant'),false);opened.dispose();
});
