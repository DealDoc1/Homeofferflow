import test from 'node:test';
import assert from 'node:assert/strict';
import {createConsumerInterviewModel} from '../src/consumer/consumer-interview-model.mjs';
import {WEB_CONSUMER_FORMS} from '../src/consumer/web-consumer-questions.generated.mjs';
import {projectStandaloneDraft} from '../src/api/standalone-form-drafts.mjs';
import {consumerFormFixture, owner} from './helpers/consumer-form-fixture.mjs';
import {consumerInterviewHost} from './helpers/consumer-interview-host.mjs';
import {packageFormFixture} from './helpers/package-form-fixture.mjs';
import {packageFormWorkspaceHost} from './helpers/package-form-workspace-host.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {createConsumerWorkspace} from '../src/consumer/consumer-workspace.mjs';
const code='TREC-38-8',schema=WEB_CONSUMER_FORMS[code],reasons=schema.fields.filter(row=>row.choiceValue);
const values={propertyAddress:'2 Fictional QA Road',buyerOne:'José QA 李',sellerOne:'Seller QA','terminationReason:option_period':true,terminationAcknowledgment:true};
const fill=(m,entries=values)=>{for(const[key,value]of Object.entries(entries))m.set(key,value);return m;};
const creates=f=>f.requests.filter(row=>row.body?.action==='create_native_standalone_draft').length;
const advance=ui=>{for(let i=0;i<8&&ui.button('Continue');i++){ui.button('Continue').props.onPress();ui.render();}assert.ok(ui.button('Prepare document'));};
async function setup(){const f=consumerFormFixture(),session=f.session();await session.loadSources();await session.recover(code);const model=session.createInterview(code);
  return {...f,session,model,props:{model,userId:owner,sourceId:session.getSource().id,sourceRevision:session.getSource().revision,isCurrent:session.isCurrent,addressLookup:session.createAddressLookup(),onSave:answers=>session.save(answers),onRecover:()=>session.recover(code),onSaved(){},onClose(){}}};}

test('termination interview contains all eight website choices, no default provision/acknowledgement and every visible question',()=>{
  const m=createConsumerInterviewModel({userId:owner,formCode:code});assert.equal(reasons.length,8);for(const field of reasons)assert.equal(m.getValues()[field.name],false);
  assert.equal(m.getValues().terminationAcknowledgment,false);assert.equal(m.getFields().some(row=>row.name==='otherTerminationBasis'),false);
  assert.match(m.introduction,/does not decide whether a termination right exists/);assert.throws(()=>m.collect());
  assert.deepEqual(m.getSteps().flatMap(step=>step.fields.map(row=>row.name)).sort(),m.getFields().map(row=>row.name).sort());
  fill(m);assert.equal(m.validateAll(),null);assert.deepEqual(m.collect().clientNames,['José QA 李']);assert.deepEqual(m.collect().sellerNames,['Seller QA']);
});

test('each printed reason and multiple reasons retain exact values; only Buyers are signing clients',()=>{
  for(const field of reasons){const m=fill(createConsumerInterviewModel({userId:owner,formCode:code}),{...values,'terminationReason:option_period':false,[field.name]:true,otherTerminationBasis:'Contract paragraph QA',buyerTwo:'Second Buyer QA',sellerTwo:'Second Seller QA'});
    assert.deepEqual(m.collect().terminationReasons,[field.choiceValue]);assert.deepEqual(m.collect().clientNames,['José QA 李','Second Buyer QA']);assert.equal(m.collect().otherTerminationBasis,field.choiceValue==='other'?'Contract paragraph QA':'');}
  const m=fill(createConsumerInterviewModel({userId:owner,formCode:code}),{...values,'terminationReason:appraisal':true});assert.deepEqual(m.collect().terminationReasons,['option_period','appraisal']);
});

test('copied website Other condition requires its paragraph only while selected; hidden text is retained for editing but omitted from the packet',()=>{
  const m=fill(createConsumerInterviewModel({userId:owner,formCode:code}));m.set('terminationReason:option_period',false);assert.match(m.validate('basis')[reasons[0].name],/at least one/);
  m.set('terminationReason:other',true);assert.equal(m.getFields().find(row=>row.name==='otherTerminationBasis').required,true);assert.ok(m.validate('basis').otherTerminationBasis);
  m.set('otherTerminationBasis','Paragraph QA — 李');assert.equal(m.collect().otherTerminationBasis,'Paragraph QA — 李');m.set('terminationReason:other',false);m.set('terminationReason:appraisal',true);
  assert.equal(m.getFields().some(row=>row.name==='otherTerminationBasis'),false);assert.equal(m.getValues().otherTerminationBasis,'Paragraph QA — 李');assert.equal(m.collect().otherTerminationBasis,'');
  m.set('terminationReason:other',true);assert.equal(m.collect().otherTerminationBasis,'Paragraph QA — 李');m.set('otherTerminationBasis','x'.repeat(1201));assert.ok(m.validate('basis').otherTerminationBasis);
});

test('native reason checkbox, conditional paragraph and explicit acknowledgement gate review/Prepare without a send',async()=>{
  const f=await setup();fill(f.model,{...values,'terminationReason:option_period':false,terminationAcknowledgment:false});const ui=consumerInterviewHost(f.props);
  assert.equal(ui.input('Property street address and city').type,'AddressInput');ui.input('Property street address and city').props.onSelectAddress({formattedAddress:'2 Full QA Road, Plano TX 75024',components:[]});
  ui.render();ui.button('Continue').props.onPress();ui.render();ui.button('Continue').props.onPress();ui.render();assert.match(ui.text,/at least one/);assert.equal(creates(f),0);
  ui.nodes.find(row=>row.props.accessibilityRole==='checkbox'&&row.props.accessibilityLabel===reasons.at(-1).label).props.onPress();ui.render();assert.ok(ui.input('Contract paragraph or addendum provision'));
  ui.input('Contract paragraph or addendum provision').props.onChangeText('Contract paragraph QA');ui.render();ui.button('Continue').props.onPress();ui.render();
  assert.match(ui.text,/release of earnest money is handled separately/);ui.button('Continue').props.onPress();ui.render();assert.match(ui.text,/Confirm the acknowledgement/);
  ui.nodes.find(row=>row.props.accessibilityRole==='checkbox').props.onPress();ui.render();ui.button('Continue').props.onPress();ui.render();assert.match(ui.text,/Review document answers/);assert.doesNotMatch(ui.text,/Buyer cannot obtain Buyer Approval/);assert.match(ui.text,/Another contract or addendum provision applies/);assert.equal(creates(f),0);
  await ui.button('Prepare document').props.onPress();ui.render();assert.match(ui.text,/Document draft saved/);assert.equal(creates(f),1);assert.equal(f.requests.filter(row=>/send|sign/.test(row.body?.action||'')).length,0);
  assert.deepEqual([...f.rows.values()][0].clientNames,['José QA 李']);ui.unmount();f.session.dispose();
});

test('lost termination save disables repeat Prepare; explicit Check recovers the same owned ID and keeps its recovery reference',async()=>{
  const f=await setup();fill(f.model);const ui=consumerInterviewHost(f.props);advance(ui);f.flags.lost=true;await ui.button('Prepare document').props.onPress();ui.render();
  assert.equal(ui.button('Prepare document').props.disabled,true);assert.equal(creates(f),1);await ui.button('Check saved document').props.onPress();ui.render();assert.ok(ui.button('Return to document package'));
  assert.equal(creates(f),1);assert.equal(f.rows.size,1);assert.equal(f.values.size,1);ui.unmount();f.session.dispose();
});

test('SDK refuses changed signer aliases, unknown/duplicate reasons, missing Other authority and nested acknowledgements',async()=>{
  const f=await setup();fill(f.model);const result=await f.session.save(f.model.collect()),row=result.agreement;
  for(const answers of [{...row.answers,buyerNames:['Seller QA']},{...row.answers,sellerNames:['José QA 李']},{...row.answers,terminationReasons:['unknown']},
    {...row.answers,terminationReasons:['option_period','option_period']},{...row.answers,terminationReasons:['other'],otherTerminationBasis:''},
    {...row.answers,otherTerminationBasis:'Unselected text'},{...row.answers,terminationAcknowledgment:{private:true}}])assert.throws(()=>projectStandaloneDraft({...row,answers},{userId:owner,agreementId:row.id}));
  f.session.dispose();
});

test('Buyer package prepares termination notice natively with Buyer/address prefills, empty Sellers and no invented provision or sending',async()=>{
  const consumer=consumerFormFixture(),f=packageFormFixture(code,{consumerRuntime:consumer.runtime}),parent=packageFormWorkspaceHost(f);await parent.model.load();await parent.model.prepare(code,parent.preparation().props.onPrepare);parent.render();assert.equal(parent.form().type,'ConsumerWorkspace');
  const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});for(let i=0;i<5;i++)await child.flush();const props=child.interview().props,m=props.model;
  assert.equal(m.getValues().buyerOne,'QA Client 李');assert.equal(m.getValues().sellerOne,'');assert.equal(m.getValues().propertyAddress,f.saved.clientInfo.propertyAddress);assert.equal(m.getValues().terminationAcknowledgment,false);assert.ok(reasons.every(field=>m.getValues()[field.name]===false));
  fill(m,{...values,buyerOne:'QA Client 李'});const ui=consumerInterviewHost(props);advance(ui);await ui.button('Prepare document').props.onPress();ui.render();await ui.button('Return to document package').props.onPress();parent.render();
  assert.ok(parent.preparation());assert.equal(creates(consumer),1);assert.equal(consumer.values.size,1);assert.equal(consumer.requests.filter(row=>/send|sign/.test(row.body?.action||'')).length,0);ui.unmount();child.unmount();parent.unmount();
});

test('termination wrapper rejects Seller-as-Buyer prefills, changed package and source, and stale accounts before creation',async()=>{
  const consumer=consumerFormFixture(),f=packageFormFixture(code,{consumerRuntime:consumer.runtime});f.saved.transaction='seller';f.saved.clientInfo.parties[0].role='seller';assert.equal(f.runtime.supports(code,'seller'),false);await assert.rejects(f.open());assert.equal(creates(consumer),0);
  f.saved.transaction='buyer';f.saved.clientInfo.parties[0].role='buyer';const child=await f.open();await child.session.loadSources();await child.session.recover(code);const m=child.session.createInterview(code);fill(m,{...values,buyerOne:'QA Client 李'});
  f.saved.version++;await assert.rejects(child.session.save(m.collect()));assert.equal(creates(consumer),0);child.dispose();
  const fresh=await setup();fill(fresh.model);fresh.sources.find(row=>row.form_code===code).source_revision='changed';await assert.rejects(fresh.session.save(fresh.model.collect()));assert.equal(creates(fresh),0);fresh.session.dispose();
  const stale=await setup();fill(stale.model);stale.flags.current=false;await assert.rejects(stale.session.save(stale.model.collect()));assert.equal(creates(stale),0);stale.session.dispose();
});
