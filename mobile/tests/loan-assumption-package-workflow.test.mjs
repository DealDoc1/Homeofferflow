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
 creditDays:'10','creditDocument:credit_report':true,'creditDocument:other':true,creditOther:'QA requested document',
 firstLoanEnabled:true,firstLoanLender:'QA Lender',firstLoanBalance:'200000',firstLoanPayment:'1500',firstAssumptionFeeCap:'1000',firstInterestRateCap:'6.5',
 secondLoanEnabled:false,varianceAdjustment:'cash',varianceTerminationThreshold:'5000',loanAssumptionReviewAcknowledgment:true};
const model=initialValues=>createConsumerInterviewModel({userId:owner,formCode:'TXR-1919',initialValues});
function fixture(){const f=consumerFormFixture();f.sources.push({id:'55555555-5555-4555-8555-555555555555',form_code:'TXR-1919',source_revision:'consumer-qa-v1',status:'approved',authorization_attested:true});return f;}
const flush=async ui=>{for(let i=0;i<5;i++)await ui.flush();};
test('loan questions start without preselected documents, loans, adjustment or acknowledgement',()=>{
 const m=model({});for(const key of ['firstLoanEnabled','secondLoanEnabled','loanAssumptionReviewAcknowledgment'])assert.equal(m.getValues()[key],false);
 for(const field of WEB_CONSUMER_FORMS['TXR-1919'].fields.filter(f=>f.choiceValue))assert.equal(m.getValues()[field.name],false);
 assert.equal(m.getValues().varianceAdjustment,'');assert.equal(m.getValues().creditDays,'');assert.equal(m.getSteps().length,8);assert.throws(()=>m.collect());m.dispose();
});
test('all credit-document combinations and first-only, second-only or both loans collect explicit terms',()=>{
 const options=['credit_report','employment','funds','financial_statement','other'];
 for(let mask=1;mask<32;mask++)for(const enabled of [['first'],['second'],['first','second']]){
  const m=model(values);options.forEach((value,i)=>m.set('creditDocument:'+value,!!(mask&(1<<i))));
  for(const side of ['first','second']){m.set(side+'LoanEnabled',enabled.includes(side));if(enabled.includes(side))for(const suffix of ['LoanLender','LoanBalance','LoanPayment','AssumptionFeeCap','InterestRateCap'])m.set(side+suffix,values['first'+suffix]);}
  assert.equal(m.validateAll(),null);const a=m.collect();assert.deepEqual(a.creditDocuments,options.filter((_,i)=>mask&(1<<i)));assert.equal(a.creditOther,mask&16?'QA requested document':'');
  for(const side of ['first','second'])assert.equal(a[side+'LoanBalance'],enabled.includes(side)?'200000':'');m.dispose();
 }
});
test('disabled loan and unselected other fields hide and leave no stale collected terms',()=>{
 const m=model(values);assert.equal(m.getFields().some(f=>f.name==='secondLoanLender'),false);m.set('secondLoanEnabled',true);
 for(const suffix of ['LoanLender','LoanBalance','LoanPayment','AssumptionFeeCap','InterestRateCap'])m.set('second'+suffix,values['first'+suffix]);
 m.set('firstLoanEnabled',false);assert.equal(m.getFields().some(f=>f.name==='firstLoanLender'),false);m.set('creditDocument:other',false);assert.equal(m.getFields().some(f=>f.name==='creditOther'),false);
 const a=m.collect();assert.equal(a.firstLoanLender,'');assert.equal(a.firstInterestRateCap,'');assert.equal(a.creditOther,'');m.set('secondLoanEnabled',false);assert.ok(m.validate('second').secondLoanEnabled);m.dispose();
});
test('credit period, money and percentage limits match shared validation and normalize explicit punctuation',()=>{
 const m=model(values);for(const days of ['','0','000','-1','1.5','1000']){m.set('creditDays',days);assert.ok(m.validate('credit').creditDays);}m.set('creditDays','001');
 for(const rate of ['0','6.125%','100']){m.set('firstInterestRateCap',rate);assert.equal(m.validateAll(),null);}
 for(const rate of ['','100.001','1.1234','-1']){m.set('firstInterestRateCap',rate);assert.ok(m.validate('first').firstInterestRateCap);}m.set('firstInterestRateCap','6.5%');m.set('firstLoanBalance','200,000.00');
 assert.equal(m.collect().firstInterestRateCap,'6.5');assert.equal(m.collect().firstLoanBalance,'200000.00');
 for(const cost of ['','-1','1.234','1000000000']){m.set('varianceTerminationThreshold',cost);assert.ok(m.validate('variance').varianceTerminationThreshold);}m.dispose();
});
test('each loan package signer requires a unique explicit email and omitted second parties clear contacts',()=>{
 const m=model(values);assert.equal(m.collect().clientNames.length,4);m.set('sellerOneEmail','buyer1@example.test');assert.ok(m.validate('contacts').sellerOneEmail);m.set('sellerOneEmail',values.sellerOneEmail);
 m.set('buyerTwo','');assert.equal(m.getValues().buyerTwoEmail,'');assert.equal(m.collect().clientNames.length,3);assert.throws(()=>m.set('secondLoanEnabled','yes'));m.dispose();
});
test('saved loan projection refuses malformed choices, nested projections, inactive terms and signing identity',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1919');const m=s.createInterview('TXR-1919');for(const [key,value]of Object.entries(values))m.set(key,value);const row=(await s.save(m.collect())).agreement;
 for(const alter of [r=>r.answers.creditDocuments=[],r=>r.answers.creditDocuments=['unknown'],r=>r.answers.creditDocuments=['funds','funds'],r=>r.answers.creditDays='0',
   r=>r.answers.firstLoanEnabled=false,r=>r.answers.secondLoanEnabled='yes',r=>r.answers.secondLoanLender='Inactive',r=>r.answers.firstLoanBalance='-1',
   r=>r.answers.firstInterestRateCap='100.01',r=>r.answers.varianceAdjustment='',r=>r.answers.loanAssumptionReviewAcknowledgment=false,r=>r.clientNames.reverse(),
   r=>r.answers.signerEmails[1]=r.answers.signerEmails[0]]){const bad=structuredClone(row);alter(bad);assert.throws(()=>projectStandaloneDraft(bad,{userId:owner,agreementId:bad.id}));}s.dispose();
});
test('actual loan-assumption child opens in Buyer and Seller packages, reviews and returns without sending',async()=>{
 for(const transaction of ['buyer','seller']){
  const consumer=fixture(),f=packageFormFixture('TXR-1919',{consumerRuntime:consumer.runtime});f.saved.transaction=transaction;f.saved.clientInfo.parties[0].role=transaction;
  f.saved.clientInfo.parties.push({name:'QA Client Two',email:'qa2@example.test',role:transaction});
  const parent=packageFormWorkspaceHost(f);await parent.model.load();await parent.model.prepare('TXR-1919',parent.preparation().props.onPrepare);parent.render();
  const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});await flush(child);const props=child.interview().props,m=props.model;
  assert.equal(m.getValues()[transaction+'One'],'QA Client 李');assert.equal(m.getValues()[transaction+'OneEmail'],'qa@example.test');assert.equal(m.getValues().loanAssumptionReviewAcknowledgment,false);
  for(const [name,value]of Object.entries(values))if(![transaction+'One',transaction+'Two',transaction+'OneEmail',transaction+'TwoEmail','propertyAddress'].includes(name))m.set(name,value);
  const ui=consumerInterviewHost(props);for(let i=0;i<7;i++){ui.button('Continue').props.onPress();ui.render();}
  assert.match(ui.text,/Credit report/);assert.match(ui.text,/QA Lender/);assert.doesNotMatch(ui.text,/Propane tanks: (Yes|No)/);
  await ui.button('Prepare document').props.onPress();ui.render();assert.ok(ui.button('Return to document package'));await ui.button('Return to document package').props.onPress();parent.render();assert.ok(parent.preparation());
  const row=[...consumer.rows.values()][0];assert.equal(row.clientNames.length,4);assert.deepEqual(row.answers[transaction+'Names'],['QA Client 李','QA Client Two']);
  assert.equal(consumer.requests.some(r=>r.body&&/send|signing/.test(r.body.action)),false);ui.unmount();child.unmount();parent.unmount();
 }
});
test('lost loan-assumption save recovers the original source and ID without another insert or private device data',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1919');const m=s.createInterview('TXR-1919');for(const [name,value]of Object.entries(values))m.set(name,value);
 f.flags.lost=true;await assert.rejects(s.save(m.collect()));s.dispose();const next=f.session(),result=await next.recover('TXR-1919');assert.equal(result.agreement.formCode,'TXR-1919');
 assert.equal(result.agreement.answers.firstLoanEnabled,true);assert.equal(f.requests.filter(r=>r.body?.action==='create_native_standalone_draft').length,1);
 for(const call of f.storageCalls.filter(r=>r.kind==='set')){assert.doesNotMatch(call.value,/@|Buyer|Seller|Road|solar/);assert.equal(call.options.keychainAccessible,'device-only');}next.dispose();
});
test('loan-assumption package binds own clients and emails and refuses an incompatible transaction',async()=>{
 const f=fixture(),p=packageFormFixture('TXR-1919',{consumerRuntime:f.runtime}),opened=await p.open();await opened.session.loadSources();await opened.session.recover('TXR-1919');const m=opened.session.createInterview('TXR-1919');
 for(const [name,value]of Object.entries(values))if(!['buyerOne','buyerTwo','buyerOneEmail','buyerTwoEmail','propertyAddress'].includes(name))m.set(name,value);
 m.set('buyerOneEmail','other@example.test');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});m.set('buyerOneEmail','qa@example.test');m.set('buyerOne','Other QA');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});
 assert.equal(f.rows.size,0);assert.equal(p.runtime.supports('TXR-1919','landlord'),false);opened.dispose();
});
