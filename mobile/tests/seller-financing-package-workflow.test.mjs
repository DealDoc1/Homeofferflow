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
 noteAmount:'250000',interestRate:'6.25',paymentPlan:'one_payment',onePaymentDueAfterMonths:'12',onePaymentInterestTiming:'maturity',
 propertyTransfer:'consent_required',casualtyInsurance:'required',escrow:'required',thirdPartyServicer:'will',escrowCostPaidBy:'buyer',sellerFinancingReviewAcknowledgment:true};
const model=initialValues=>createConsumerInterviewModel({userId:owner,formCode:'TXR-1914',initialValues});
function fixture(){const f=consumerFormFixture();f.sources.push({id:'55555555-5555-4555-8555-555555555555',form_code:'TXR-1914',source_revision:'consumer-qa-v1',status:'approved',authorization_attested:true});return f;}
const flush=async ui=>{for(let i=0;i<5;i++)await ui.flush();};
const installments={installmentAmount:'1500.50',installmentInterestStyle:'plus_interest',installmentBeginsAfterMonths:'0',payoffAfterMonths:'999',interestOnlyMonths:'1'};
test('financing source questions start without selected terms or acknowledgement',()=>{
 const m=model({});for(const key of ['paymentPlan','propertyTransfer','casualtyInsurance','escrow','noteAmount','interestRate'])assert.equal(m.getValues()[key],'');
 for(const field of WEB_CONSUMER_FORMS['TXR-1914'].fields.filter(f=>f.choiceValue))assert.equal(m.getValues()[field.name],false);
 assert.equal(m.getValues().sellerFinancingReviewAcknowledgment,false);assert.equal(m.getSteps().length,8);assert.throws(()=>m.collect());m.dispose();
});
test('all credit selections, three payment plans and escrow branches collect only agreed active terms',()=>{
 const options=['credit_report','employment','funds','financial_statement','other'];
 for(let mask=1;mask<32;mask++)for(const plan of ['one_payment','monthly_installments','interest_only_then_installments'])for(const escrow of ['required','not_required']){
  const m=model({...values,...installments,paymentPlan:plan,escrow});options.forEach((value,i)=>m.set('creditDocument:'+value,!!(mask&(1<<i))));
  assert.equal(m.validateAll(),null);const a=m.collect();assert.deepEqual(a.creditDocuments,options.filter((_,i)=>mask&(1<<i)));assert.equal(a.creditOther,mask&16?'QA requested document':'');
  assert.equal(a.installmentAmount,plan==='one_payment'?'':'1,500.50');assert.equal(a.interestOnlyMonths,plan==='interest_only_then_installments'?'1':'');assert.equal(a.thirdPartyServicer,escrow==='required'?'will':'');m.dispose();
 }
});
test('switching payment and escrow choices hides and clears all inactive terms',()=>{
 const m=model({...values,...installments,paymentPlan:'interest_only_then_installments'});assert.ok(m.getFields().find(f=>f.name==='interestOnlyMonths'));assert.equal(m.getFields().some(f=>f.name==='onePaymentDueAfterMonths'),false);
 m.set('paymentPlan','monthly_installments');assert.equal(m.getFields().some(f=>f.name==='interestOnlyMonths'),false);assert.equal(m.collect().interestOnlyMonths,'');
 m.set('paymentPlan','one_payment');m.set('escrow','not_required');m.set('creditDocument:other',false);const a=m.collect();
 for(const key of ['installmentAmount','installmentInterestStyle','installmentBeginsAfterMonths','payoffAfterMonths','interestOnlyMonths','thirdPartyServicer','escrowCostPaidBy','creditOther'])assert.equal(a[key],'');
 assert.equal(m.getFields().some(f=>f.name==='thirdPartyServicer'),false);m.dispose();
});
test('money, month and four-decimal rate input limits mirror shared financing validation',()=>{
 const m=model(values);for(const amount of ['0','-1','12,34','1.234','1000000000']){m.set('noteAmount',amount);assert.ok(m.validate('note').noteAmount);}
 for(const amount of ['0001.5','999999999.99','1,234.00']){m.set('noteAmount',amount);assert.equal(m.validateAll(),null);}assert.equal(m.collect().noteAmount,'1,234');
 for(const rate of ['0','6.1234','100']){m.set('interestRate',rate);assert.equal(m.validateAll(),null);}for(const rate of ['100.0001','1.12345','6.25%','-1']){m.set('interestRate',rate);assert.ok(m.validate('note').interestRate);}
 m.set('interestRate','6.25');for(const months of ['0','000','999']){m.set('onePaymentDueAfterMonths',months);assert.equal(m.validateAll(),null);}
 m.set('paymentPlan','monthly_installments');for(const [key,value]of Object.entries(installments))m.set(key,value);m.set('payoffAfterMonths','0');assert.ok(m.validate('payment').payoffAfterMonths);m.dispose();
});
test('every financing signer needs a distinct contact and omitted second parties clear their emails',()=>{
 const m=model(values);assert.equal(m.collect().clientNames.length,4);m.set('sellerOneEmail','buyer1@example.test');assert.ok(m.validate('contacts').sellerOneEmail);m.set('sellerOneEmail',values.sellerOneEmail);
 m.set('buyerTwo','');assert.equal(m.getValues().buyerTwoEmail,'');assert.equal(m.collect().clientNames.length,3);assert.throws(()=>m.set('sellerFinancingReviewAcknowledgment','yes'));m.dispose();
});
test('saved financing DTO rejects missing or inactive branches, invalid limits and signer changes',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1914');const m=s.createInterview('TXR-1914');for(const [key,value]of Object.entries(values))m.set(key,value);const row=(await s.save(m.collect())).agreement;
 for(const alter of [r=>r.answers.creditDocuments=[],r=>r.answers.creditDocuments=['unknown'],r=>r.answers.noteAmount='0',r=>r.answers.interestRate='100.0001',
   r=>r.answers.paymentPlan='unknown',r=>r.answers.onePaymentDueAfterMonths='',r=>r.answers.installmentAmount='Inactive',r=>r.answers.escrow='not_required',
   r=>r.answers.escrowCostPaidBy='unknown',r=>r.answers.sellerFinancingReviewAcknowledgment=false,r=>r.clientNames.reverse(),r=>r.answers.signerEmails[1]=r.answers.signerEmails[0]]){
  const bad=structuredClone(row);alter(bad);assert.throws(()=>projectStandaloneDraft(bad,{userId:owner,agreementId:bad.id}));
 }s.dispose();
});
test('actual seller-financing child opens in Buyer and Seller packages, reviews and returns without sending',async()=>{
 for(const transaction of ['buyer','seller']){
  const consumer=fixture(),f=packageFormFixture('TXR-1914',{consumerRuntime:consumer.runtime});f.saved.transaction=transaction;f.saved.clientInfo.parties[0].role=transaction;
  f.saved.clientInfo.parties.push({name:'QA Client Two',email:'qa2@example.test',role:transaction});
  const parent=packageFormWorkspaceHost(f);await parent.model.load();await parent.model.prepare('TXR-1914',parent.preparation().props.onPrepare);parent.render();
  const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});await flush(child);const props=child.interview().props,m=props.model;
  assert.equal(m.getValues()[transaction+'One'],'QA Client 李');assert.equal(m.getValues()[transaction+'OneEmail'],'qa@example.test');assert.equal(m.getValues().sellerFinancingReviewAcknowledgment,false);
  for(const [name,value]of Object.entries(values))if(![transaction+'One',transaction+'Two',transaction+'OneEmail',transaction+'TwoEmail','propertyAddress'].includes(name))m.set(name,value);
  const ui=consumerInterviewHost(props);for(let i=0;i<7;i++){ui.button('Continue').props.onPress();ui.render();}
  assert.match(ui.text,/Credit report/);assert.match(ui.text,/Promissory-note amount/);assert.doesNotMatch(ui.text,/Propane tanks: (Yes|No)/);
  await ui.button('Prepare document').props.onPress();ui.render();assert.ok(ui.button('Return to document package'));await ui.button('Return to document package').props.onPress();parent.render();assert.ok(parent.preparation());
  const row=[...consumer.rows.values()][0];assert.equal(row.clientNames.length,4);assert.deepEqual(row.answers[transaction+'Names'],['QA Client 李','QA Client Two']);
  assert.equal(consumer.requests.some(r=>r.body&&/send|signing/.test(r.body.action)),false);ui.unmount();child.unmount();parent.unmount();
 }
});
test('lost seller-financing save recovers the original source and ID without another insert or private device data',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1914');const m=s.createInterview('TXR-1914');for(const [name,value]of Object.entries(values))m.set(name,value);
 f.flags.lost=true;await assert.rejects(s.save(m.collect()));s.dispose();const next=f.session(),result=await next.recover('TXR-1914');assert.equal(result.agreement.formCode,'TXR-1914');
 assert.equal(result.agreement.answers.paymentPlan,'one_payment');assert.equal(f.requests.filter(r=>r.body?.action==='create_native_standalone_draft').length,1);
 for(const call of f.storageCalls.filter(r=>r.kind==='set')){assert.doesNotMatch(call.value,/@|Buyer|Seller|Road|solar/);assert.equal(call.options.keychainAccessible,'device-only');}next.dispose();
});
test('seller-financing package binds own clients and emails and refuses an incompatible transaction',async()=>{
 const f=fixture(),p=packageFormFixture('TXR-1914',{consumerRuntime:f.runtime}),opened=await p.open();await opened.session.loadSources();await opened.session.recover('TXR-1914');const m=opened.session.createInterview('TXR-1914');
 for(const [name,value]of Object.entries(values))if(!['buyerOne','buyerTwo','buyerOneEmail','buyerTwoEmail','propertyAddress'].includes(name))m.set(name,value);
 m.set('buyerOneEmail','other@example.test');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});m.set('buyerOneEmail','qa@example.test');m.set('buyerOne','Other QA');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});
 assert.equal(f.rows.size,0);assert.equal(p.runtime.supports('TXR-1914','landlord'),false);opened.dispose();
});
