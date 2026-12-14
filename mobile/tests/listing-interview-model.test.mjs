import test from 'node:test';
import assert from 'node:assert/strict';
import {createListingInterviewModel as create} from '../src/listing/listing-interview-model.mjs';
import {WEB_LISTING_FORMS as forms,WEB_LISTING_RULES as rules} from '../src/listing/web-listing-questions.generated.mjs';
const userId='11111111-1111-4111-8111-111111111111';
const sale={seller_one:'José QA 李',seller_two:'',property_address:'1 Fictional Road',term_start:'2026-12-08',term_end:'2027-03-08',listing_price:'350,000',fee_basis:'percentage',fee_amount:'2.5',additional_fee_basis:'none',mls_filing:'standard',internet_display:'full',hoa:'no',keybox:'yes',disclose_buyer_expenses:'yes',intermediary:'not_authorized',foreign_person:'unanswered',signer_plan:'clients_and_associate',financing:[],addenda:[]};
const lease={landlord_one:'QA Landlord',property_address:'1 Fictional Road',term_start:'2026-12-08',term_end:'2027-03-08',listing_price:'2,500',lease_min_months:'12',lease_max_months:'24',fee_scope:'with_other_broker',fee_basis:'month_percentage',fee_amount:'100',cobroker_basis:'month_percentage',cobroker_amount:'50',renewal_basis:'other',renewal_other:'No renewal compensation',sale_fee_basis:'percentage',sale_fee_amount:'0',mls_filing:'standard',internet_display:'full',make_ready:'not_authorized',hoa:'no',keybox:'yes',intermediary:'not_authorized',signer_plan:'clients_and_associate',addenda:[]};
const make=(code='TXR-1101',changes={})=>create({formCode:code,userId,initialValues:{...(code==='TXR-1101'?sale:lease),...changes}});
const formData=data=>({get:name=>data[name]??'',getAll:name=>Array.isArray(data[name])?[...data[name]]:[]});

test('all151 questions and six steps stay available without defaulting party names, fees or consent',()=>{
 for(const formCode of Object.keys(forms)){
  const model=create({formCode,userId});assert.deepEqual(model.getSteps().map(s=>s.id),['0','1','2','3','4','5']);assert.deepEqual(Object.keys(model.getValues()),forms[formCode].fields.map(f=>f.name));
  assert.equal(model.getValues().listing_price,'');assert.equal(model.getValues().fee_basis,'');assert.equal(model.getValues().signer_plan,'');assert.deepEqual(model.getValues().addenda,[]);assert.equal(model.validateAll().stepId,'0');assert.throws(()=>model.collect(),error=>error.validation.stepId==='0');
 }
 assert.throws(()=>create({formCode:'TXR-9999',userId}),/supported/);assert.throws(()=>create({formCode:'TXR-1101',userId:''}),/Sign in/);
});
test('ordinary sale and landlord answers produce the exact canonical DTO without authority fields',()=>{
 for(const [formCode,input]of [['TXR-1101',sale],['TXR-1102',lease]]){
  const model=create({formCode,userId,initialValues:{...input,agent_user_id:'untrusted',formSourceId:'injected',_for_signing:true}});assert.equal(model.validateAll(),null);assert.deepEqual(model.collect(),rules[formCode].collect(formData(input)));assert.equal(model.collect().agreementData.listing_price,formCode==='TXR-1101'?'350000':'2500');assert.equal('agent_user_id'in model.collect().agreementData,false);assert.equal('formSourceId'in model.getValues(),false);
 }
});
test('sale fee, MLS and lead branches follow source behavior without leaking hidden stale entries',()=>{
 for(const fee_basis of ['percentage','flat','none'])for(const mls_filing of ['standard','delayed','none'])for(const built_before_1978 of ['yes','no','unanswered']){
  const input={...sale,fee_basis,fee_amount:'0',other_compensation:'Negotiated terms',mls_filing,mls_delay_days:'3',mls_delay_purpose:'Agreed delay',built_before_1978};const model=create({formCode:'TXR-1101',userId,initialValues:input});assert.equal(model.validateAll(),null);assert.deepEqual(model.collect(),rules['TXR-1101'].collect(formData(input)));
  assert.equal(model.getFields().some(f=>f.name==='fee_amount'),fee_basis!=='none');assert.equal(model.getFields().some(f=>f.name==='mls_delay_days'),mls_filing==='delayed');assert.equal(model.getRequestedDocuments().some(d=>d.code==='C'),built_before_1978==='yes');
 }
});
test('lease flood/lead requests and hidden compensation, preference and make-ready answers preserve the source rules',()=>{
 for(const built_before_1978 of ['yes','no','unanswered'])for(const include_rental_preferences of ['yes','no']){
  const input={...lease,built_before_1978,include_rental_preferences,animals:'not_permitted',animal_deposit:'999',yard:'tenant',yard_contractor:'stale',security_deposit:'1,000',make_ready_limit:'999',make_ready_service_fee:'old',mls_filing:'none',mls_delay_days:'8',mls_delay_purpose:'old'};
  const model=create({formCode:'TXR-1102',userId,initialValues:input});assert.equal(model.validateAll(),null);assert.deepEqual(model.collect(),rules['TXR-1102'].collect(formData(input)));assert.ok(model.getRequestedDocuments().some(d=>d.code==='B'));assert.equal(model.getRequestedDocuments().some(d=>d.code==='C'),built_before_1978!=='no');assert.equal(model.getFields().some(f=>f.name==='security_deposit'),include_rental_preferences==='yes');assert.equal(model.getFields().some(f=>f.name==='animal_deposit'),false);assert.equal(model.getFields().some(f=>f.name==='make_ready_limit'),false);
 }
});
test('a nested preference stays hidden whenever any parent condition is hidden, even if stale child answers match',()=>{
 const model=make('TXR-1102',{include_rental_preferences:'no',animals:'permitted',animal_deposit:'300',yard:'named_contractor',yard_contractor:'Stale contractor'});assert.equal(model.getFields().some(f=>f.name==='animal_deposit'),false);assert.equal(model.getFields().some(f=>f.name==='yard_contractor'),false);assert.equal('animal_deposit'in model.collect().agreementData,false);
 model.set('include_rental_preferences','yes');assert.equal(model.getFields().find(f=>f.name==='animal_deposit').value,'300');assert.equal(model.collect().agreementData.animal_deposit,'300');model.set('include_rental_preferences','no');assert.equal('animal_deposit'in model.collect().agreementData,false);
});
test('required condition changes, calendar dates, email, character limits and explicit options validate visibly',()=>{
 const model=make();model.set('mls_filing','delayed');assert.ok(model.validate('2').mls_delay_days);assert.ok(model.validate('2').mls_delay_purpose);model.set('mls_delay_days','3');model.set('mls_delay_purpose','Agreed');assert.deepEqual(model.validate('2'),{});
 model.set('term_start','2026-02-29');assert.ok(model.validate('1').term_start);model.set('term_start','2028-02-29');model.set('term_end','2028-03-01');assert.deepEqual(model.validate('1'),{});
 model.set('client_email','invalid');assert.ok(model.validate('0').client_email);model.set('client_email','qa@example.test');model.set('county','x'.repeat(121));assert.ok(model.validate('0').county);model.set('county','Grayson');model.set('keybox','invented');assert.ok(model.validate('2').keybox);assert.throws(()=>model.validate('unavailable'),/step/);
});
test('final semantic validation uses canonical negotiated-fee, date and cobroker messages',()=>{
 const saleModel=make('TXR-1101',{term_end:'2026-11-01'});assert.equal(saleModel.validateAll().errors._form,'The listing end date must be on or after its start date.');saleModel.set('term_end','2027-01-01');saleModel.set('fee_amount','101');assert.match(saleModel.validateAll().errors._form,/compensation/);
 const leaseModel=make('TXR-1102',{cobroker_amount:'101'});assert.match(leaseModel.validateAll().errors._form,/cannot exceed/);leaseModel.set('cobroker_amount','0');assert.equal(leaseModel.validateAll(),null);assert.equal(leaseModel.collect().agreementData.cobroker_amount,'0');
});
test('checkboxes and returned views are private copies; hidden implicit lease codes stay server-mapped',()=>{
 const input={...lease,addenda:['A','B','C','L'],other_documents:'Separate report'};const model=create({formCode:'TXR-1102',userId,initialValues:input});input.addenda.push('K');assert.deepEqual(model.getValues().addenda,['A']);assert.deepEqual(model.getRequestedDocuments().map(d=>d.code),['A','B','C','L']);
 const before=model.getValues();assert.throws(()=>model.set('addenda',['A','A']),/once/);assert.throws(()=>model.set('addenda',['B']),/available/);assert.throws(()=>model.set('listing_price',{secret:'no'}),/text/);assert.throws(()=>model.set('agent_user_id','other'),/question/);assert.deepEqual(model.getValues(),before);
 const fields=model.getFields(),steps=model.getSteps(),notes=model.getNotices();fields[0].value='tampered';steps[0].title='tampered';notes[0].text='tampered';const values=model.getValues();values.addenda.push('D');assert.notEqual(model.getFields()[0].value,'tampered');assert.notEqual(model.getSteps()[0].title,'tampered');assert.notEqual(model.getNotices()[0].text,'tampered');assert.deepEqual(model.getValues().addenda,['A']);
});
test('pre-1978 lead selection and fee-unit help use the canonical condition adapter',()=>{
 const model=make('TXR-1101',{built_before_1978:'yes'});model.set('addenda',[]);assert.ok(model.getValues().addenda.includes('C'));assert.ok(model.getFields().some(f=>f.name==='lead_knowledge'));
 assert.match(model.getFields().find(f=>f.name==='fee_amount').help,/percentage of the sales price/);model.set('fee_basis','flat');assert.match(model.getFields().find(f=>f.name==='fee_amount').help,/dollar amount/);model.set('fee_basis','none');assert.equal(model.getFields().some(f=>f.name==='fee_amount'),false);
});
test('disposal closes all data views and collection without persisting or sending',()=>{
 const model=make();model.dispose();for(const read of [()=>model.getValues(),()=>model.getSteps(),()=>model.getFields(),()=>model.getNotices(),()=>model.getRequestedDocuments(),()=>model.collect(),()=>model.validateAll(),()=>model.isDirty(),()=>model.set('seller_one','Late')])assert.throws(read,/closed/);model.dispose();
});

test('defaults and inherited values never appear as user edits; reverting answers clears dirty state',()=>{
 const inherited=Object.create({seller_one:'Wrong person',fee_amount:'99',listing_price:'900000'});const fresh=create({formCode:'TXR-1101',userId,initialValues:inherited});assert.equal(fresh.getValues().seller_one,'');assert.equal(fresh.getValues().fee_amount,'');assert.equal(fresh.getValues().listing_price,'');assert.equal(fresh.isDirty(),false);fresh.set('seller_one','QA Person');assert.equal(fresh.isDirty(),true);fresh.set('seller_one','');assert.equal(fresh.isDirty(),false);
 const model=create({formCode:'TXR-1102',userId});assert.equal(model.getValues().built_before_1978,'unanswered');assert.equal(model.getValues().include_rental_preferences,'no');assert.equal(model.isDirty(),false);model.getValues().addenda.push('A');assert.equal(model.isDirty(),false);model.set('addenda',['A']);assert.equal(model.isDirty(),true);model.set('addenda',[]);assert.equal(model.isDirty(),false);
});
