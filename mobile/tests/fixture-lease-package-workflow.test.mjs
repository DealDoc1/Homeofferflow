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
 'leasedFixtureTypes:solar_panels':true,'leasedFixtureTypes:other':true,leasedFixturesOther:'QA leased fixture',
 'assumedFixtureLeases:solar_panels':true,buyerFirstCost:'250.50',removalChoice:'will_not',deliveryChoice:'not_received',fixtureLeaseReviewAcknowledgment:true};
const model=initialValues=>createConsumerInterviewModel({userId:owner,formCode:'TXR-1954',initialValues});
function fixture(){const f=consumerFormFixture();f.sources.push({id:'55555555-5555-4555-8555-555555555555',form_code:'TXR-1954',source_revision:'consumer-qa-v1',status:'approved',authorization_attested:true});return f;}
const flush=async ui=>{for(let i=0;i<5;i++)await ui.flush();};
test('fixture source questions start with no preselected rights or acknowledgement',()=>{
 const m=model({}),fields=WEB_CONSUMER_FORMS['TXR-1954'].fields;
 assert.equal(fields.filter(f=>f.choiceValue).length,10);for(const field of fields.filter(f=>f.choiceValue))assert.equal(m.getValues()[field.name],false);
 for(const key of ['removalChoice','deliveryChoice','buyerFirstCost'])assert.equal(m.getValues()[key],'');assert.equal(m.getValues().fixtureLeaseReviewAcknowledgment,false);
 assert.throws(()=>m.collect());assert.equal(m.getSteps().length,6);m.dispose();
});
test('every nonempty fixture combination collects only the explicitly selected options',()=>{
 const options=['solar_panels','propane_tanks','water_softener','security_system','other'];
 for(let mask=1;mask<32;mask++){
  const m=model(values);for(const prefix of ['leasedFixtureTypes','assumedFixtureLeases'])options.forEach((value,i)=>m.set(prefix+':'+value,!!(mask&(1<<i))));
  m.set('leasedFixturesOther','QA Other');m.set('assumedFixtureLeasesOther','QA Other lease');
  assert.equal(m.validateAll(),null);const a=m.collect();assert.deepEqual(a.leasedFixtureTypes,options.filter((_,i)=>mask&(1<<i)));assert.deepEqual(a.assumedFixtureLeases,a.leasedFixtureTypes);
  assert.equal(a.leasedFixturesOther,mask&16?'QA Other':'');m.dispose();
 }
 const m=model(values);m.set('assumedFixtureLeases:solar_panels',false);assert.ok(m.validate('assumption')['assumedFixtureLeases:solar_panels']);assert.throws(()=>m.collect());m.dispose();
});
test('conditional other and oral terms are required only when selected and inactive terms are cleared',()=>{
 const m=model(values);assert.ok(m.getFields().find(f=>f.name==='leasedFixturesOther'));assert.equal(m.getFields().some(f=>f.name==='assumedFixtureLeasesOther'),false);
 m.set('assumedFixtureLeases:other',true);assert.ok(m.validate('assumption').assumedFixtureLeasesOther);m.set('assumedFixtureLeasesOther','Lease QA');
 m.set('deliveryChoice','oral_notice');assert.ok(m.validate('delivery').oralFixtureLeaseNotice);m.set('oralFixtureLeaseNotice','Explicit oral QA');assert.equal(m.collect().oralFixtureLeaseNotice,'Explicit oral QA');
 m.set('deliveryChoice','received');m.set('leasedFixtureTypes:other',false);m.set('assumedFixtureLeases:other',false);const a=m.collect();
 assert.equal(a.oralFixtureLeaseNotice,'');assert.equal(a.leasedFixturesOther,'');assert.equal(a.assumedFixtureLeasesOther,'');assert.equal(m.getFields().some(f=>f.name==='oralFixtureLeaseNotice'),false);m.dispose();
});
test('cost stays optional with bounded dollars and every signer needs a unique explicit email',()=>{
 const m=model(values);for(const cost of ['','0','1,250.50','999999999.99']){m.set('buyerFirstCost',cost);assert.equal(m.validateAll(),null);}
 for(const cost of ['-1','1.234','1000000000','not agreed']){m.set('buyerFirstCost',cost);assert.ok(m.validate('assumption').buyerFirstCost);}
 m.set('buyerFirstCost','');m.set('sellerOneEmail','buyer1@example.test');assert.ok(m.validate('contacts').sellerOneEmail);m.set('sellerOneEmail',values.sellerOneEmail);
 m.set('buyerTwo','');assert.equal(m.getValues().buyerTwoEmail,'');assert.equal(m.collect().clientNames.length,3);assert.throws(()=>m.set('leasedFixtureTypes:other','yes'));m.dispose();
});
test('actual fixture child opens in Buyer and Seller packages, reviews and returns without sending',async()=>{
 for(const transaction of ['buyer','seller']){
  const consumer=fixture(),f=packageFormFixture('TXR-1954',{consumerRuntime:consumer.runtime});f.saved.transaction=transaction;f.saved.clientInfo.parties[0].role=transaction;
  f.saved.clientInfo.parties.push({name:'QA Client Two',email:'qa2@example.test',role:transaction});
  const parent=packageFormWorkspaceHost(f);await parent.model.load();await parent.model.prepare('TXR-1954',parent.preparation().props.onPrepare);parent.render();
  const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});await flush(child);const props=child.interview().props,m=props.model;
  assert.equal(m.getValues()[transaction+'One'],'QA Client 李');assert.equal(m.getValues()[transaction+'OneEmail'],'qa@example.test');assert.equal(m.getValues().fixtureLeaseReviewAcknowledgment,false);
  for(const [name,value]of Object.entries(values))if(![transaction+'One',transaction+'Two',transaction+'OneEmail',transaction+'TwoEmail','propertyAddress'].includes(name))m.set(name,value);
  const ui=consumerInterviewHost(props);for(let i=0;i<5;i++){ui.button('Continue').props.onPress();ui.render();}
  assert.match(ui.text,/Solar panels/);assert.match(ui.text,/Copies due after effective date/);assert.doesNotMatch(ui.text,/Propane tanks: (Yes|No)/);
  await ui.button('Prepare document').props.onPress();ui.render();assert.ok(ui.button('Return to document package'));await ui.button('Return to document package').props.onPress();parent.render();assert.ok(parent.preparation());
  const row=[...consumer.rows.values()][0];assert.equal(row.clientNames.length,4);assert.deepEqual(row.answers[transaction+'Names'],['QA Client 李','QA Client Two']);
  assert.equal(consumer.requests.some(r=>r.body&&/send|signing/.test(r.body.action)),false);ui.unmount();child.unmount();parent.unmount();
 }
});
test('lost fixture save recovers the original source and ID without another insert or private device data',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1954');const m=s.createInterview('TXR-1954');for(const [name,value]of Object.entries(values))m.set(name,value);
 f.flags.lost=true;await assert.rejects(s.save(m.collect()));s.dispose();const next=f.session(),result=await next.recover('TXR-1954');assert.equal(result.agreement.formCode,'TXR-1954');
 assert.deepEqual(result.agreement.answers.leasedFixtureTypes,['solar_panels','other']);assert.equal(f.requests.filter(r=>r.body?.action==='create_native_standalone_draft').length,1);
 for(const call of f.storageCalls.filter(r=>r.kind==='set')){assert.doesNotMatch(call.value,/@|Buyer|Seller|Road|solar/);assert.equal(call.options.keychainAccessible,'device-only');}next.dispose();
});
test('saved projections reject invalid fixture choices, inactive terms, acknowledgements and signer changes',async()=>{
 const f=fixture(),s=f.session();await s.loadSources();await s.recover('TXR-1954');const m=s.createInterview('TXR-1954');for(const [name,value]of Object.entries(values))m.set(name,value);const row=(await s.save(m.collect())).agreement;
 for(const alter of [r=>r.answers.leasedFixtureTypes=['unknown'],r=>r.answers.assumedFixtureLeases=[],r=>r.answers.leasedFixtureTypes=['solar_panels','solar_panels'],
  r=>r.answers.assumedFixtureLeasesOther='Inactive',r=>r.answers.oralFixtureLeaseNotice='Inactive',r=>r.answers.buyerFirstCost='-1',r=>r.answers.deliveryChoice='unknown',
  r=>r.answers.removalChoice='',r=>r.answers.fixtureLeaseReviewAcknowledgment=false,r=>r.clientNames.reverse(),r=>r.answers.signerEmails[1]=r.answers.signerEmails[0]]){
   const bad=structuredClone(row);alter(bad);assert.throws(()=>projectStandaloneDraft(bad,{userId:owner,agreementId:bad.id}));
 }s.dispose();
});
test('fixture package binds own clients and emails and refuses an incompatible transaction',async()=>{
 const f=fixture(),p=packageFormFixture('TXR-1954',{consumerRuntime:f.runtime}),opened=await p.open();await opened.session.loadSources();await opened.session.recover('TXR-1954');const m=opened.session.createInterview('TXR-1954');
 for(const [name,value]of Object.entries(values))if(!['buyerOne','buyerTwo','buyerOneEmail','buyerTwoEmail','propertyAddress'].includes(name))m.set(name,value);
 m.set('buyerOneEmail','other@example.test');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});m.set('buyerOneEmail','qa@example.test');m.set('buyerOne','Other QA');await assert.rejects(opened.session.save(m.collect()),{code:'standalone_answers_invalid'});
 assert.equal(f.rows.size,0);assert.equal(p.runtime.supports('TXR-1954','landlord'),false);opened.dispose();
});
