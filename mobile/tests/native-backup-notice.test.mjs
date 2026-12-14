import test from 'node:test';
import assert from 'node:assert/strict';
import {createConsumerInterviewModel} from '../src/consumer/consumer-interview-model.mjs';
import {WEB_CONSUMER_FORMS} from '../src/consumer/web-consumer-questions.generated.mjs';
import {projectStandaloneDraft, buildStandaloneCreate} from '../src/api/standalone-form-drafts.mjs';
import {consumerFormFixture, owner, sourceId, requestId} from './helpers/consumer-form-fixture.mjs';
import {consumerInterviewHost} from './helpers/consumer-interview-host.mjs';
import {packageFormFixture} from './helpers/package-form-fixture.mjs';
import {packageFormWorkspaceHost} from './helpers/package-form-workspace-host.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {createConsumerWorkspace} from '../src/consumer/consumer-workspace.mjs';
const code = 'TREC-62-0';
export const noticeValues = {propertyAddress: '2 Fictional QA Road', buyerOne: 'Buyer QA', sellerOne: 'José QA 李',
  deliveryDate: '2026-12-09', sellerNoticeAcknowledgment: true};
const fill = (model, values = noticeValues) => {for (const [key,value] of Object.entries(values)) model.set(key,value); return model;};
const creates = f => f.requests.filter(row => row.body?.action === 'create_native_standalone_draft').length;
const advance = ui => {for(let i=0;i<8&&ui.button('Continue');i++){ui.button('Continue').props.onPress();ui.render();} assert.ok(ui.button('Prepare document'));};
async function setup() {
  const f = consumerFormFixture(), session = f.session(); await session.loadSources(); await session.recover(code); const model = session.createInterview(code);
  const props = {model, userId: owner, sourceId: session.getSource().id, sourceRevision: session.getSource().revision,
    isCurrent: session.isCurrent, addressLookup: session.createAddressLookup(), onSave: answers => session.save(answers),
    onRecover: () => session.recover(code), onSaved() {}, onClose() {}};
  return {...f, session, model, props};
}

test('notice covers every website question, leaves delivery/confirmation blank and retains seller-only signer names', () => {
  const m=createConsumerInterviewModel({userId:owner,formCode:code});assert.equal(m.getValues().deliveryDate,'');assert.equal(m.getValues().sellerNoticeAcknowledgment,false);
  assert.equal(m.validateAll().stepId,'parties');assert.throws(()=>m.collect());fill(m,{...noticeValues,sellerTwo:'Second Seller QA',buyerTwo:'Second Buyer QA'});
  const body=m.collect();assert.deepEqual(body.clientNames,['José QA 李','Second Seller QA']);assert.deepEqual(body.buyerNames,['Buyer QA','Second Buyer QA']);
  assert.equal(body.deliveryDate,'2026-12-09');assert.deepEqual(m.getSteps().flatMap(step=>step.fields.map(field=>field.name)).sort(),WEB_CONSUMER_FORMS[code].fields.map(field=>field.name).sort());
  assert.match(m.getFields().find(field=>field.name==='deliveryDate').help,/If delivery changes, prepare a new copy/);
});

test('calendar/date and distinct-party validation never substitutes a default or computes notice eligibility', () => {
  const m=fill(createConsumerInterviewModel({userId:owner,formCode:code}));
  for(const date of ['', '2026-02-30', '12/09/2026']) {m.set('deliveryDate',date);assert.ok(m.validate('notice').deliveryDate);assert.throws(()=>m.collect());}
  m.set('deliveryDate','2028-02-29');assert.equal(m.collect().deliveryDate,'2028-02-29');m.set('buyerOne','josé qa 李');assert.ok(m.validate('parties').buyerOne||m.validate('parties').sellerOne);
  m.set('buyerOne','Different Buyer QA');m.set('sellerNoticeAcknowledgment',false);assert.ok(m.validate('notice').sellerNoticeAcknowledgment);
  assert.throws(()=>m.set('sellerNoticeAcknowledgment','true'));
});

test('notice uses Google address input and the native calendar picker with explicit acknowledgement/review before Prepare', async () => {
  const f=await setup(),ui=consumerInterviewHost(f.props);fill(f.model,{...noticeValues,deliveryDate:'',sellerNoticeAcknowledgment:false});ui.render();
  const address=ui.input('Property street address and city');assert.equal(address.type,'AddressInput');address.props.onSelectAddress({formattedAddress:'2 Full QA Road, Plano, TX 75024',components:[]});ui.render();
  ui.button('Continue').props.onPress();ui.render();const date=ui.input('Date this notice will be delivered to Buyer');assert.equal(date.type,'DateInput');assert.equal(date.props.value,'');
  ui.button('Continue').props.onPress();ui.render();assert.match(ui.text,/Complete date this notice/);assert.equal(creates(f),0);
  date.props.onChange('2026-12-09');ui.render();ui.nodes.find(row=>row.props.accessibilityRole==='checkbox').props.onPress();ui.render();
  ui.button('Continue').props.onPress();ui.render();assert.match(ui.text,/Review document answers/);assert.match(ui.text,/Buyer QA/);assert.equal(creates(f),0);
  await ui.button('Prepare document').props.onPress();ui.render();assert.equal(creates(f),1);assert.match(ui.text,/Document draft saved/);
  const saved=[...f.rows.values()][0];assert.deepEqual(saved.clientNames,['José QA 李']);assert.equal(saved.answers.deliveryDate,'2026-12-09');assert.equal(f.values.size,1);
  ui.unmount();f.session.dispose();
});

test('notice lost response restores the same owned seller record without another create or invitation', async () => {
  const f=await setup();fill(f.model);const ui=consumerInterviewHost(f.props);advance(ui);f.flags.lost=true;
  await ui.button('Prepare document').props.onPress();ui.render();assert.equal(ui.button('Prepare document').props.disabled,true);assert.equal(creates(f),1);
  await ui.button('Check saved document').props.onPress();ui.render();assert.ok(ui.button('Return to document package'));assert.equal(creates(f),1);
  assert.equal(f.requests.filter(row=>/send|sign/.test(row.body?.action||'')).length,0);assert.equal(f.values.size,1);ui.unmount();f.session.dispose();
});

test('SDK notice projection rejects buyer-as-signer, bad date/confirmation, unknown fields and nested authority', async () => {
  const f=await setup();fill(f.model);const result=await f.session.save(f.model.collect());const row=result.agreement;
  for(const answers of [{...row.answers,sellerNames:['Buyer QA']},{...row.answers,buyerNames:['José QA 李']},
    {...row.answers,deliveryDate:'2026-02-30'},{...row.answers,sellerNoticeAcknowledgment:false},{...row.answers,providerId:'PRIVATE'}]) {
    assert.throws(()=>projectStandaloneDraft({...row,answers},{userId:owner,agreementId:row.id}));
  }
  assert.throws(()=>buildStandaloneCreate({formCode:code,sourceId,sourceRevision:'qa',requestId,answers:{...f.model.collect(),sellerNames:'PRIVATE'}}));
  f.session.dispose();
});

test('seller package opens notice inside native workspace with seller/address prefills, blank buyer/date and no automatic sending', async () => {
  const consumer=consumerFormFixture(),f=packageFormFixture(code,{consumerRuntime:consumer.runtime});f.saved.transaction='seller';f.saved.clientInfo.parties[0].role='seller';
  const parent=packageFormWorkspaceHost(f);await parent.model.load();await parent.model.prepare(code,parent.preparation().props.onPrepare);parent.render();assert.equal(parent.form().type,'ConsumerWorkspace');
  const child=representationWorkspaceHost(parent.form().props,{factory:createConsumerWorkspace});for(let i=0;i<5;i++)await child.flush();
  const props=child.interview().props,m=props.model;assert.equal(m.getValues().sellerOne,'QA Client 李');assert.equal(m.getValues().propertyAddress,f.saved.clientInfo.propertyAddress);
  assert.equal(m.getValues().buyerOne,'');assert.equal(m.getValues().deliveryDate,'');assert.equal(m.getValues().sellerNoticeAcknowledgment,false);
  fill(m,{...noticeValues,sellerOne:'QA Client 李'});const ui=consumerInterviewHost(props);advance(ui);await ui.button('Prepare document').props.onPress();ui.render();await ui.button('Return to document package').props.onPress();parent.render();
  assert.ok(parent.preparation());assert.equal(creates(consumer),1);assert.equal(consumer.values.size,1);
  assert.equal(consumer.requests.filter(row=>/send|sign/.test(row.body?.action||'')).length,0);ui.unmount();child.unmount();parent.unmount();
});

test('notice package wrapper never prefills buyers as sellers or saves changed/unmatched client details', async () => {
  const consumer=consumerFormFixture(),f=packageFormFixture(code,{consumerRuntime:consumer.runtime});assert.equal(f.runtime.supports(code,'buyer'),false);await assert.rejects(f.open());
  assert.equal(creates(consumer),0);f.saved.transaction='seller';f.saved.clientInfo.parties[0].role='seller';const child=await f.open();await child.session.loadSources();await child.session.recover(code);
  const m=child.session.createInterview(code);fill(m);await assert.rejects(child.session.save(m.collect()));assert.equal(creates(consumer),0);
  fill(m,{...noticeValues,sellerOne:'QA Client 李'});f.saved.version++;await assert.rejects(child.session.save(m.collect()));assert.equal(creates(consumer),0);child.dispose();
});
