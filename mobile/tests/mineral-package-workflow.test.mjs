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
 buyerOneEmail:'buyer1@example.test',buyerTwoEmail:'buyer2@example.test',sellerOneEmail:'seller1@example.test',sellerTwoEmail:'seller2@example.test',reservationChoice:'undivided_interest',undividedInterest:'25.125%',surfaceRights:'not_waived',mineralReviewAcknowledgment:true};
const model=initialValues=>createConsumerInterviewModel({userId:owner,formCode:'TXR-1905',initialValues});
function fixture(){const f=consumerFormFixture();f.sources.push({id:'55555555-5555-4555-8555-555555555555',form_code:'TXR-1905',source_revision:'consumer-qa-v1',status:'approved',authorization_attested:true});return f;}
const flush=async ui=>{for(let i=0;i<5;i++)await ui.flush();};

test('all printed mineral questions are native, terms/acknowledgment begin blank, both parties are required',()=>{
 const m=model({});assert.deepEqual(Object.keys(m.getValues()).sort(),[...WEB_CONSUMER_FORMS['TXR-1905'].fields.map(f=>f.name),'buyerOneEmail','buyerTwoEmail','sellerOneEmail','sellerTwoEmail'].sort());
 assert.equal(m.getValues().reservationChoice,'');assert.equal(m.getValues().surfaceRights,'');assert.equal(m.getValues().mineralReviewAcknowledgment,false);
 assert.equal(m.getFields().some(f=>f.name==='undividedInterest'),false);assert.ok(m.validate('parties').buyerOne);assert.ok(m.validate('parties').sellerOne);assert.throws(()=>m.collect());m.dispose();
});
test('shared reservation condition requires percentage only for an undivided interest and clears hidden terms',()=>{
 const m=model(values);assert.equal(m.getFields().find(f=>f.name==='undividedInterest').required,true);assert.equal(m.collect().undividedInterest,'25.125');
 for(const value of ['','100.001','-1','1.1234','text']){m.set('undividedInterest',value);assert.ok(m.validate('reservation').undividedInterest);}
 for(const value of ['0','100','25.125%']){m.set('undividedInterest',value);assert.equal(m.validateAll(),null);}
 m.set('reservationChoice','all');assert.equal(m.getValues().undividedInterest,'');assert.equal(m.getFields().some(f=>f.name==='undividedInterest'),false);assert.equal(m.collect().undividedInterest,'');
 m.set('reservationChoice','undivided_interest');assert.ok(m.validateAll());m.dispose();
});
test('four names remain Buyer then Seller; duplicates, invented options and coerced acknowledgment refuse collection',()=>{
 const m=model(values);assert.deepEqual(m.collect().clientNames,['QA Buyer 李','QA Buyer Two','QA Seller José','QA Seller Two']);
 m.set('sellerOne','qa buyer 李');assert.ok(m.validate('parties').sellerOne);m.set('sellerOne',values.sellerOne);
 m.set('surfaceRights','unknown');assert.ok(m.validate('surface').surfaceRights);m.set('surfaceRights','waived');assert.throws(()=>m.set('mineralReviewAcknowledgment','true'));
 m.set('buyerTwo','李'.repeat(181));assert.ok(m.validateAll());m.dispose();
});
test('actual package child prepares four-party mineral addendum from Buyer and Seller packages without signatures',async()=>{
 for(const transaction of ['buyer','seller']){
  const consumer=fixture(),f=packageFormFixture('TXR-1905',{consumerRuntime:consumer.runtime});f.saved.transaction=transaction;f.saved.clientInfo.parties[0].role=transaction;
  f.saved.clientInfo.parties.push({name:'QA Client Two',email:'qa2@example.test',role:transaction});
  const parent=packageFormWorkspaceHost(f);await parent.model.load();await parent.model.prepare('TXR-1905',parent.preparation().props.onPrepare);parent.render();assert.equal(parent.form().type,'ConsumerWorkspace');
  const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});await flush(child);const props=child.interview().props,m=props.model;
  assert.equal(m.getValues()[transaction+'One'],'QA Client 李');assert.equal(m.getValues()[transaction+'Two'],'QA Client Two');assert.equal(m.getValues()[transaction==='buyer'?'sellerOne':'buyerOne'],'');
  assert.equal(m.getValues().mineralReviewAcknowledgment,false);assert.equal(m.getValues().reservationChoice,'');
  for(const [name,value]of Object.entries(values))if(![transaction+'One',transaction+'Two',transaction+'OneEmail',transaction+'TwoEmail','propertyAddress'].includes(name))m.set(name,value);
  const form=consumerInterviewHost(props);for(let i=0;i<8&&form.button('Continue');i++){form.button('Continue').props.onPress();form.render();}
  await form.button('Prepare document').props.onPress();form.render();assert.ok(form.button('Return to document package'));await form.button('Return to document package').props.onPress();parent.render();
  assert.ok(parent.preparation());assert.equal(consumer.rows.size,1);const row=[...consumer.rows.values()][0];assert.equal(row.clientNames.length,4);assert.deepEqual(row.answers[transaction+'Names'],['QA Client 李','QA Client Two']);
  assert.equal(consumer.requests.some(r=>r.body&&/send|signing/.test(r.body.action)),false);assert.equal(consumer.values.size,1);
  form.unmount();child.unmount();parent.unmount();
 }
});
test('package clients cannot be replaced while opposite-side parties remain explicitly entered',async()=>{
 const consumer=fixture(),f=packageFormFixture('TXR-1905',{consumerRuntime:consumer.runtime}),opened=await f.open();await opened.session.loadSources();await opened.session.recover('TXR-1905');const m=opened.session.createInterview('TXR-1905');
 for(const [name,value]of Object.entries(values))m.set(name,value);
 await assert.rejects(opened.session.save(m.collect()),/Use the clients saved/);assert.equal(consumer.rows.size,0);assert.equal(f.runtime.supports('TXR-1905','landlord'),false);opened.dispose();
});
test('lost mineral save recovers the same four-party source from device-only UUID without a second create',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1905');const m=s.createInterview('TXR-1905');for(const [name,value]of Object.entries(values))m.set(name,value);
 f.flags.lost=true;await assert.rejects(s.save(m.collect()));s.dispose();const next=f.session(),result=await next.recover('TXR-1905');assert.equal(result.agreement.formCode,'TXR-1905');assert.equal(result.agreement.clientNames.length,4);assert.equal(f.requests.filter(r=>r.body?.action==='create_native_standalone_draft').length,1);
 for(const call of f.storageCalls.filter(r=>r.kind==='set')){assert.doesNotMatch(call.value,/@|Buyer|Seller|Road|mineral/);assert.equal(call.options.keychainAccessible,'device-only');}next.dispose();
});
test('typed mineral projection binds both-party alias, normalized terms, explicit review and original count limits',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1905');const m=s.createInterview('TXR-1905');for(const [name,value]of Object.entries(values))m.set(name,value);const saved=(await s.save(m.collect())).agreement;
 for(const alter of [r=>r.clientNames.reverse(),r=>r.answers.surfaceRights='unknown',r=>r.answers.mineralReviewAcknowledgment=false,r=>r.answers.undividedInterest='101',r=>r.answers.buyerNames=[],r=>r.answers.reservationChoice='all']){
  const bad=structuredClone(saved);alter(bad);assert.throws(()=>projectStandaloneDraft(bad,{userId:owner,agreementId:bad.id}));
 }
 assert.throws(()=>copyStandaloneAnswers('TXR-1506',{clientNames:['One','Two','Three'],consumerRole:'buyer',additionalNotice:'',noticeAcknowledgment:true,signerPlan:'consumers_and_associate'}));s.dispose();
});

test('signing contacts require unique explicit emails and hidden second contacts are cleared',()=>{
 const m=model(values);m.set('sellerOneEmail','buyer1@example.test');assert.ok(m.validate('contacts').sellerOneEmail);m.set('sellerOneEmail','invalid');assert.ok(m.validate('contacts').sellerOneEmail);
 m.set('sellerOneEmail','SELLER1@example.test');assert.equal(m.collect().signerEmails[2],'seller1@example.test');m.set('buyerTwo','');assert.equal(m.getValues().buyerTwoEmail,'');assert.equal(m.getFields().some(f=>f.name==='buyerTwoEmail'),false);
 m.set('buyerTwo','Second Buyer');assert.ok(m.validate('contacts').buyerTwoEmail);m.dispose();
});
test('saved own-client email cannot be overridden even when the mineral names match',async()=>{
 const consumer=fixture(),f=packageFormFixture('TXR-1905',{consumerRuntime:consumer.runtime}),opened=await f.open();await opened.session.loadSources();await opened.session.recover('TXR-1905');const m=opened.session.createInterview('TXR-1905');
 for(const [name,value]of Object.entries(values))if(!['buyerOne','buyerTwo','buyerOneEmail','buyerTwoEmail','propertyAddress'].includes(name))m.set(name,value);
 m.set('buyerOneEmail','other@example.test');await assert.rejects(opened.session.save(m.collect()),/saved client signing emails/);assert.equal(consumer.rows.size,0);opened.dispose();
});

test('client-contact correction stays editable and never becomes an uncertain save or sends a request',async()=>{
 const consumer=fixture(),f=packageFormFixture('TXR-1905',{consumerRuntime:consumer.runtime}),opened=await f.open();await opened.session.loadSources();await opened.session.recover('TXR-1905');const m=opened.session.createInterview('TXR-1905');
 for(const [name,value]of Object.entries(values))if(!['buyerOne','buyerTwo','buyerOneEmail','buyerTwoEmail','propertyAddress'].includes(name))m.set(name,value);
 m.set('buyerOneEmail','other@example.test');const source=opened.session.getSource(),ui=consumerInterviewHost({model:m,userId:owner,sourceId:source.id,sourceRevision:source.revision,isCurrent:()=>true,onSave:a=>opened.session.save(a),onRecover:()=>opened.session.recover('TXR-1905'),onClose(){}});
 for(let i=0;i<4;i++){ui.button('Continue').props.onPress();ui.render();}await ui.button('Prepare document').props.onPress();ui.render();
 assert.match(ui.text,/Use the saved client signing emails/);assert.equal(ui.button('Prepare document').props.disabled,false);assert.equal(ui.button('Check saved document'),undefined);assert.equal(consumer.rows.size,0);ui.unmount();opened.dispose();
});
