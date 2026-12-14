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
 buyerOneEmail:'buyer1@example.test',buyerTwoEmail:'buyer2@example.test',sellerOneEmail:'seller1@example.test',sellerTwoEmail:'seller2@example.test','reviewType:environmental':true,'reviewType:wetlands':true,terminationDays:'10',environmentalReviewAcknowledgment:true};
const model=initialValues=>createConsumerInterviewModel({userId:owner,formCode:'TXR-1917',initialValues});
function fixture(){const f=consumerFormFixture();f.sources.push({id:'55555555-5555-4555-8555-555555555555',form_code:'TXR-1917',source_revision:'consumer-qa-v1',status:'approved',authorization_attested:true});return f;}
const flush=async ui=>{for(let i=0;i<5;i++)await ui.flush();};test('all environmental source questions are native and review rights/acknowledgement start unchecked',()=>{
 const m=model({}),choices=WEB_CONSUMER_FORMS['TXR-1917'].fields.filter(f=>f.choiceValue);
 assert.deepEqual(choices.map(f=>f.choiceValue),['environmental','species','wetlands']);for(const choice of choices)assert.equal(m.getValues()[choice.name],false);
 assert.equal(m.getValues().environmentalReviewAcknowledgment,false);assert.equal(m.getValues().terminationDays,'');assert.match(m.getFields().find(f=>f.name==='terminationDays').label,/contract's effective date/);
 assert.doesNotMatch(m.introduction,/private draft|source-form/);assert.throws(()=>m.collect());m.dispose();
});
test('every nonempty review combination collects exactly its explicit rights in source order',()=>{
 for(let mask=1;mask<8;mask++){
  const m=model(values),reviews=['environmental','species','wetlands'];reviews.forEach((choice,i)=>m.set('reviewType:'+choice,!!(mask&(1<<i))));
  assert.equal(m.validateAll(),null);assert.deepEqual(m.collect().reviewTypes,reviews.filter((_,i)=>mask&(1<<i)));assert.equal(m.collect().terminationDays,'10');m.dispose();
 }
 const m=model(values);for(const key of ['environmental','species','wetlands'])m.set('reviewType:'+key,false);assert.match(m.validate('reviews')['reviewType:environmental'],/at least one/);assert.throws(()=>m.collect());m.dispose();
});
test('environmental period requires explicit positive whole days and checkbox types cannot be coerced',()=>{
 const m=model(values);for(const days of ['','0','000','-1','1.5','1000','tomorrow']){m.set('terminationDays',days);assert.ok(m.validate('reviews').terminationDays);}
 for(const days of ['1','001','999']){m.set('terminationDays',days);assert.equal(m.validateAll(),null);}
 assert.throws(()=>m.set('reviewType:species','yes'));assert.throws(()=>m.set('environmentalReviewAcknowledgment',1));m.dispose();
});
test('environmental parties and contacts stay distinct and use the original Buyer then Seller order',()=>{
 const m=model(values);assert.equal(m.collect().clientNames.length,4);assert.deepEqual(m.collect().signerEmails,['buyer1@example.test','buyer2@example.test','seller1@example.test','seller2@example.test']);
 m.set('sellerOne','QA Buyer 李');assert.ok(m.validate('parties').sellerOne);m.set('sellerOne',values.sellerOne);m.set('sellerOneEmail','buyer1@example.test');assert.ok(m.validate('contacts').sellerOneEmail);
 m.set('buyerTwo','');assert.equal(m.getValues().buyerTwoEmail,'');assert.equal(m.getFields().some(f=>f.name==='buyerTwoEmail'),false);m.dispose();
});
test('actual environmental child opens in Buyer/Seller packages and saves back to native preparation without sending',async()=>{
 for(const transaction of ['buyer','seller']){
  const consumer=fixture(),f=packageFormFixture('TXR-1917',{consumerRuntime:consumer.runtime});f.saved.transaction=transaction;f.saved.clientInfo.parties[0].role=transaction;f.saved.clientInfo.parties.push({name:'QA Client Two',email:'qa2@example.test',role:transaction});
  const parent=packageFormWorkspaceHost(f);await parent.model.load();await parent.model.prepare('TXR-1917',parent.preparation().props.onPrepare);parent.render();const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});await flush(child);const props=child.interview().props,m=props.model;
  assert.equal(m.getValues()[transaction+'One'],'QA Client 李');assert.equal(m.getValues()[transaction+'OneEmail'],'qa@example.test');assert.equal(m.getValues()[transaction==='buyer'?'sellerOne':'buyerOne'],'');assert.equal(m.getValues().environmentalReviewAcknowledgment,false);assert.equal(m.getValues()['reviewType:environmental'],false);
  for(const [name,value]of Object.entries(values))if(![transaction+'One',transaction+'Two',transaction+'OneEmail',transaction+'TwoEmail','propertyAddress'].includes(name))m.set(name,value);
  const form=consumerInterviewHost(props);for(let i=0;i<4;i++){form.button('Continue').props.onPress();form.render();}
  assert.match(form.text,/Environmental assessment/);assert.match(form.text,/Wetlands/);assert.doesNotMatch(form.text,/Threatened\/endangered species: (Yes|No)/);
  await form.button('Prepare document').props.onPress();form.render();assert.ok(form.button('Return to document package'));await form.button('Return to document package').props.onPress();parent.render();assert.ok(parent.preparation());
  const row=[...consumer.rows.values()][0];assert.equal(row.clientNames.length,4);assert.deepEqual(row.answers.reviewTypes,['environmental','wetlands']);assert.deepEqual(row.answers[transaction+'Names'],['QA Client 李','QA Client Two']);assert.equal(consumer.requests.some(r=>r.body&&/send|signing/.test(r.body.action)),false);
  form.unmount();child.unmount();parent.unmount();
 }
});
test('lost environmental save recovers the same original source without another insert',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1917');const m=s.createInterview('TXR-1917');for(const [name,value]of Object.entries(values))m.set(name,value);
 f.flags.lost=true;await assert.rejects(s.save(m.collect()));s.dispose();const next=f.session(),result=await next.recover('TXR-1917');assert.equal(result.agreement.formCode,'TXR-1917');assert.deepEqual(result.agreement.answers.reviewTypes,['environmental','wetlands']);assert.equal(f.requests.filter(r=>r.body?.action==='create_native_standalone_draft').length,1);
 for(const call of f.storageCalls.filter(r=>r.kind==='set')){assert.doesNotMatch(call.value,/@|Buyer|Seller|Road|wetlands/);assert.equal(call.options.keychainAccessible,'device-only');}next.dispose();
});
test('saved projection refuses unknown/empty/duplicate reviews, wrong periods, contacts and acknowledgements',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1917');const m=s.createInterview('TXR-1917');for(const [name,value]of Object.entries(values))m.set(name,value);const row=(await s.save(m.collect())).agreement;
 for(const alter of [r=>r.answers.reviewTypes=['unknown'],r=>r.answers.reviewTypes=[],r=>r.answers.reviewTypes=['species','species'],r=>r.answers.terminationDays='0',r=>r.clientNames.reverse(),r=>r.answers.signerEmails[1]=r.answers.signerEmails[0],r=>r.answers.environmentalReviewAcknowledgment=false]){const bad=structuredClone(row);alter(bad);assert.throws(()=>projectStandaloneDraft(bad,{userId:owner,agreementId:bad.id}));}s.dispose();
});
test('saved own-client details stay bound to the environmental package and reject before saving',async()=>{
 const f=fixture(),p=packageFormFixture('TXR-1917',{consumerRuntime:f.runtime}),opened=await p.open();await opened.session.loadSources();await opened.session.recover('TXR-1917');const m=opened.session.createInterview('TXR-1917');
 for(const [name,value]of Object.entries(values))if(!['buyerOne','buyerTwo','buyerOneEmail','buyerTwoEmail','propertyAddress'].includes(name))m.set(name,value);
 m.set('buyerOneEmail','other@example.test');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});m.set('buyerOneEmail','qa@example.test');m.set('buyerOne','Other QA');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});assert.equal(f.rows.size,0);assert.equal(p.runtime.supports('TXR-1917','landlord'),false);opened.dispose();
});

test('review checkbox visually distinguishes unselected rights from selected rights without changing save state',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1917');const m=s.createInterview('TXR-1917');for(const [name,value]of Object.entries(values))m.set(name,value);m.set('reviewType:environmental',false);
 const source=s.getSource(),ui=consumerInterviewHost({model:m,userId:owner,sourceId:source.id,sourceRevision:source.revision,isCurrent:()=>true,onSave:a=>s.save(a),onRecover:()=>s.recover('TXR-1917'),onClose(){}});
 for(let i=0;i<2;i++){ui.button('Continue').props.onPress();ui.render();}
 const option=()=>ui.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityRole==='checkbox'&&n.props.accessibilityLabel==='Environmental assessment');
 const before=option().props.style.backgroundColor;assert.equal(option().props.accessibilityState.checked,false);option().props.onPress();ui.render();assert.equal(option().props.accessibilityState.checked,true);assert.notEqual(option().props.style.backgroundColor,before);assert.match(ui.text,/✓ Selected/);assert.equal(f.rows.size,0);ui.unmount();s.dispose();
});
