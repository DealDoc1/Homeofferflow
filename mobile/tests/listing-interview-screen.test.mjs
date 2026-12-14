import test from 'node:test';
import assert from 'node:assert/strict';
import {listingInterviewHost as render} from './helpers/listing-interview-host.mjs';
import {createListingInterviewModel as create} from '../src/listing/listing-interview-model.mjs';
import {listingAddressSelection} from '../src/listing/listing-address-selection.mjs';
const userId='11111111-1111-4111-8111-111111111111',sourceId='22222222-2222-4222-8222-222222222222',agreementId='33333333-3333-4333-8333-333333333333';
const sale={seller_one:'José QA 李',property_address:'1 Fictional Road',term_start:'2026-12-08',term_end:'2027-03-08',listing_price:'350,000',fee_basis:'percentage',fee_amount:'2.5',additional_fee_basis:'none',mls_filing:'standard',internet_display:'full',hoa:'no',keybox:'yes',disclose_buyer_expenses:'yes',intermediary:'not_authorized',foreign_person:'unanswered',signer_plan:'clients_and_associate',financing:[],addenda:[]};
const lease={landlord_one:'QA Landlord',property_address:'1 Fictional Road',term_start:'2026-12-08',term_end:'2027-03-08',listing_price:'2,500',lease_min_months:'12',lease_max_months:'24',fee_scope:'with_other_broker',fee_basis:'month_percentage',fee_amount:'100',cobroker_basis:'month_percentage',cobroker_amount:'50',renewal_basis:'other',renewal_other:'No renewal compensation',sale_fee_basis:'percentage',sale_fee_amount:'0',mls_filing:'standard',internet_display:'full',make_ready:'not_authorized',hoa:'no',keybox:'yes',intermediary:'not_authorized',signer_plan:'clients_and_associate',addenda:[]};
function setup({formCode='TXR-1101',blank=false,...overrides}={}){
 const model=create({formCode,userId,initialValues:blank?{}:formCode==='TXR-1101'?sale:lease}),calls=[];
 const receipt={agreement:{id:agreementId,userId,sourceId,sourceRevision:'source-v1',formCode,status:'draft',version:'2026-12-08T12:00:00Z'}};
 const props={model,userId,sourceId,sourceRevision:'source-v1',isCurrent:()=>true,onPrepare:async payload=>{calls.push(payload);return receipt;},onRecover:async()=>({kind:'not_found'}),onClose(){calls.push('close');},...overrides};
 const ui=render(props);return Object.assign(ui,{model,calls,receipt,toReview(){for(let i=0;i<5;i++){assert.ok(ui.button('Continue'));ui.button('Continue').props.onPress();ui.render();}return ui;}});
}
const selection={formattedAddress:'2 Fictional Avenue, Sherman, TX 75090',components:[['2','2','street_number'],['Fictional Avenue','Fictional Ave','route'],['Sherman','Sherman','locality'],['Texas','TX','administrative_area_level_1'],['Grayson County','Grayson County','administrative_area_level_2'],['75090','75090','postal_code']].map(([long_name,short_name,type])=>({long_name,short_name,types:[type]}))};
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};

test('sale and lease listing leave decisions cannot discard newer edits or revive a closed screen',()=>{
 for(const formCode of ['TXR-1101','TXR-1102']){
  const ui=setup({formCode}),field=ui.model.getSteps()[0].fields.find(row=>row.name=== (formCode==='TXR-1101'?'seller_one':'landlord_one'));
  ui.input(field.label).props.onChangeText('Retained QA client');ui.render();ui.back();const old=ui.alerts[0];
  old[2][0].onPress();ui.back();assert.equal(ui.alerts.length,2);
  old[2][1].onPress();assert.equal(ui.calls.includes('close'),false);old[2][0].onPress();
  ui.input(field.label).props.onChangeText('Unintended QA client');ui.button('Continue').props.onPress();ui.render();
  assert.equal(ui.input(field.label).props.value,'Retained QA client');
  const leave=ui.alerts[1][2][1].onPress;leave();leave();assert.equal(ui.calls.filter(x=>x==='close').length,1);
  ui.render();ui.render();assert.equal(ui.tree===null,true);ui.unmount();
 }
});

test('a pristine listing stays closed across subsequent render/effect cycles',()=>{
 const ui=setup({blank:true});const back=ui.button('Back to your workspace').props.onPress;
 back();ui.render();ui.render();assert.equal(ui.tree===null,true);back();
 assert.equal(ui.calls.filter(x=>x==='close').length,1);ui.unmount();
});

test('both forms retain all six source steps, native dates, review and explicit prepare without automatic writes',async()=>{
 for(const formCode of ['TXR-1101','TXR-1102']){
  const ui=setup({formCode});assert.match(ui.text,/Step 1 of 6/);assert.equal(ui.calls.length,0);ui.button('Continue').props.onPress();ui.render();assert.equal(ui.input('Listing starts').type,'DateInput');
  for(let i=0;i<4;i++){ui.button('Continue').props.onPress();ui.render();}assert.match(ui.text,/Review before preparing/);assert.match(ui.text,/Related documents requested/);assert.ok(ui.button('Prepare agreement'));assert.equal(ui.calls.length,0);await ui.button('Prepare agreement').props.onPress();ui.render();assert.equal(ui.calls.length,1);assert.equal(ui.calls[0].agreementData.listing_price,formCode==='TXR-1101'?'350000':'2500');assert.match(ui.text,/listing agreement is saved/);assert.equal(ui.button('Prepare agreement'),undefined);
 }
});
test('required question and final semantic errors route visibly without invoking prepare',()=>{
 const ui=setup({blank:true});ui.button('Continue').props.onPress();ui.render();assert.match(ui.text,/Complete seller 1 full legal name/);assert.equal(ui.calls.length,0);
 const valid=setup().toReview();valid.model.set('term_end','2026-11-01');valid.button('Prepare agreement').props.onPress();valid.render();assert.match(valid.text,/end date must be on or after/);assert.equal(valid.calls.length,0);
});
test('uncertain save freezes editing and repeated submission until the same request is checked',async()=>{
 const gate=deferred(),ui=setup({onPrepare:()=>gate.promise}).toReview();const prepare=ui.button('Prepare agreement').props.onPress;
 const work=prepare();await prepare();ui.render();assert.equal(ui.button('Prepare agreement').props.disabled,true);gate.reject(Error('fictional lost response'));await work;ui.render();assert.match(ui.text,/could not be confirmed/);assert.equal(ui.button('Prepare agreement').props.disabled,true);assert.ok(ui.button('Check saved agreement'));
 await ui.button('Check saved agreement').props.onPress();ui.render();assert.match(ui.text,/No saved agreement was found/);assert.equal(ui.button('Prepare agreement').props.disabled,false);
});
test('malformed or other-account receipts cannot be presented as saved; recovery reuses the owned receipt',async()=>{
 const ui=setup({onPrepare:async()=>({agreement:{userId:'other'}})}).toReview();await ui.button('Prepare agreement').props.onPress();ui.render();assert.match(ui.text,/could not be confirmed/);let recovered=0;ui.render({onRecover:async()=>{recovered++;return {...ui.receipt,kind:'saved_agreement'};},onPrepared:async receipt=>{assert.equal(receipt.agreement.id,agreementId);}});await ui.button('Check saved agreement').props.onPress();ui.render();assert.equal(recovered,1);assert.ok(ui.button('Review saved listing'));await ui.button('Review saved listing').props.onPress();assert.equal(ui.calls.length,0);
});
test('checkbox groups toggle once per rendered state and stale hidden callbacks cannot restore old answers',()=>{
 const ui=setup();ui.button('Continue').props.onPress();ui.render();ui.button('Continue').props.onPress();ui.render();const button=ui.button('Which financing options may be advertised?: Conventional');button.props.onPress();button.props.onPress();ui.render();assert.deepEqual(ui.model.getValues().financing,['conventional']);
 const amount=setup();amount.button('Continue').props.onPress();amount.render();const old=amount.input('Agreed listing broker fee');amount.button('How is the listing broker’s fee calculated?: Other compensation only').props.onPress();amount.render();old.props.onChangeText('9');assert.equal(amount.model.getValues().fee_amount,'2.5');assert.equal(amount.input('Agreed listing broker fee'),undefined);
});
test('address selection uses the existing Google input, blocks navigation while resolving and updates only matching fields',()=>{
 const ui=setup({addressLookup:{isCurrent:()=>true}}),input=ui.input('Property address');assert.equal(input.type,'AddressInput');input.props.onSelecting(true);ui.render();assert.equal(ui.button('Continue').props.disabled,true);input.props.onSelectAddress(selection);input.props.onSelecting(false);ui.render();assert.equal(ui.model.getValues().property_address,selection.formattedAddress);assert.equal(ui.model.getValues().city,'Sherman');assert.equal(ui.model.getValues().county,'Grayson');assert.equal(ui.button('Continue').props.disabled,false);
 const before=ui.model.getValues();input.props.onSelectAddress({formattedAddress:'invalid',components:'bad'});assert.deepEqual(ui.model.getValues(),before);assert.match(ui.render().text,/address could not be used/);
 assert.deepEqual(listingAddressSelection('client_address',selection),{client_address:'2 Fictional Avenue',client_city_state_zip:'Sherman, TX 75090'});assert.deepEqual(listingAddressSelection('broker_notice_address',selection),{broker_notice_address:'2 Fictional Avenue',broker_notice_city_state_zip:'Sherman, TX 75090'});assert.throws(()=>listingAddressSelection('not-an-address',selection),/available/);
});
test('Back navigates steps and clean exits, while dirty or uncertain exits require explicit discard confirmation',()=>{
 const clean=setup({blank:true});clean.back();assert.deepEqual(clean.calls,['close']);assert.equal(clean.alerts.length,0);
 const dirty=setup({blank:true});dirty.input('Seller 1 full legal name').props.onChangeText('Unsaved QA');dirty.render();dirty.back();assert.equal(dirty.calls.length,0);assert.equal(dirty.alerts.length,1);dirty.alerts[0][2][0].onPress();assert.equal(dirty.calls.length,0);dirty.back();dirty.alerts[1][2][1].onPress();assert.deepEqual(dirty.calls,['close']);
 const steps=setup();steps.button('Continue').props.onPress();steps.render();steps.back();steps.render();assert.match(steps.text,/Step 1 of 6/);assert.equal(steps.calls.length,0);
});
test('late account/source/unmount responses and input callbacks cannot expose stale saved listings',async()=>{
 for(const end of ['account','source','unmount']){
  const gate=deferred();let current=true;const ui=setup({isCurrent:()=>current,onPrepare:()=>gate.promise}).toReview();const work=ui.button('Prepare agreement').props.onPress();
  if(end==='account')current=false;else if(end==='source')ui.render({sourceId:agreementId});else ui.unmount();const before=ui.updates.length;gate.resolve(ui.receipt);await work;assert.equal(ui.updates.length,before);if(end==='account')assert.equal(ui.render().nodes.length,0);else if(end==='source'){ui.input('Seller 1 full legal name').props.onChangeText('New context');ui.render();assert.match(ui.text,/Step 1 of 6/);assert.doesNotMatch(ui.text,/listing agreement is saved/);}
 }
});

test('optional source sections remain collapsed until requested, and validation expands a failing section without losing focus state',()=>{
 const ui=setup();assert.equal(ui.input('County'),undefined);assert.equal(ui.button('Seller contact and legal description').props.accessibilityState.expanded,false);assert.match(ui.text,/\+ Seller contact and legal description/);ui.model.set('county','x'.repeat(121));ui.button('Continue').props.onPress();ui.render();assert.ok(ui.input('County'));assert.match(ui.text,/within 120 characters/);ui.input('County').props.onChangeText('Grayson');ui.render();assert.ok(ui.input('County'));assert.equal(ui.model.getValues().county,'Grayson');
});
test('every visible canonical question has the correct native input or option controls across both interviews',()=>{
 for(const formCode of ['TXR-1101','TXR-1102']){const ui=setup({formCode});for(let index=0;index<6;index++){
  const step=ui.model.getSteps()[index];for(const field of step.fields){for(const label of field.details){const group=ui.button(label);assert.ok(group,label);if(!group.props.accessibilityState.expanded){group.props.onPress();ui.render();}}
   if(field.options)for(const option of field.options.filter(option=>option.value!==''))assert.ok(ui.button(`${field.label}: ${option.label}`),field.name);else {const input=ui.input(field.label);assert.ok(input,field.name);if(field.type==='textarea'){assert.equal(input.props.multiline,true);assert.equal(input.props.numberOfLines,3);}}
  }
  if(index<5){ui.button('Continue').props.onPress();ui.render();}
 }}
});

test('property selection retains the400-character field allowance without borrowing the shorter mailing-address cap',()=>{
 const long={...selection,formattedAddress:'2 '+ 'A'.repeat(350),components:selection.components.map(part=>part.types.includes('route')?{...part,long_name:'A'.repeat(350),short_name:'A'.repeat(350)}:part)};assert.equal(listingAddressSelection('property_address',long).property_address,long.formattedAddress);assert.throws(()=>listingAddressSelection('client_address',long),/complete client address/);
 const missing={formattedAddress:'3 Fictional Road',components:[]};assert.deepEqual(listingAddressSelection('property_address',missing),{property_address:'3 Fictional Road',city:'',county:''});
});
