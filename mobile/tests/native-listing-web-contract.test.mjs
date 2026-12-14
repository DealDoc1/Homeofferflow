import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {WEB_LISTING_FORMS as forms,WEB_LISTING_RULES as rules,applyWebListingConditions as conditions} from '../src/listing/web-listing-questions.generated.mjs';
const require=createRequire(import.meta.url),clone=v=>JSON.parse(JSON.stringify(v));
const web=Object.fromEntries(['1101','1102'].map(code=>['TXR-'+code,require('../../assets/txr'+code+'-interview.js')]));
const values=data=>({get:name=>data[name]??'',getAll:name=>Array.isArray(data[name])?[...data[name]]:[]});
const sale={seller_one:'José QA 李',seller_two:'',property_address:'1 Fictional Road',term_start:'2026-12-08',term_end:'2027-03-08',listing_price:'350,000',fee_basis:'percentage',fee_amount:'2.5',additional_fee_basis:'none',mls_filing:'standard',internet_display:'full',hoa:'no',financing:[],addenda:[]};
const lease={landlord_one:'QA Landlord',term_start:'2026-12-08',term_end:'2027-03-08',listing_price:'2,500',lease_min_months:'12',lease_max_months:'24',fee_scope:'with_other_broker',fee_basis:'month_percentage',fee_amount:'100',cobroker_basis:'month_percentage',cobroker_amount:'50',renewal_basis:'other',renewal_other:'No renewal compensation',sale_fee_basis:'percentage',sale_fee_amount:'0',mls_filing:'standard',internet_display:'full',make_ready:'not_authorized',addenda:[]};
test('native schemas retain canonical steps, named controls, labels, limits, help and source identities',()=>{
 for(const [code,count]of [['TXR-1101',55],['TXR-1102',96]]){
  const form=forms[code];assert.equal(form.steps.length,6);assert.equal(form.fields.length,count);assert.equal(new Set(form.fields.map(f=>f.name)).size,count);
  assert.equal(form.sourceSha256,createHash('sha256').update(readFileSync(new URL('../../assets/txr'+code.slice(4)+'-interview.js',import.meta.url),'utf8').replace(/\r\n/g,'\n')).digest('hex'));
  for(const f of form.fields){assert.ok(f.label);assert.ok(form.steps.some(s=>s.id===f.step));if(f.type==='select'||f.type==='checkbox')assert.ok(f.options.length);}
  for(const name of ['property_address','term_start','term_end','listing_price','mls_filing','built_before_1978','signer_plan','broker_notice_email'])assert.ok(form.fields.find(f=>f.name===name));
  assert.match(form.notes.map(n=>n.text).join(' '),/Review|review/);
  for(const [name,limit]of Object.entries(web[code].textLimits))assert.equal(form.fields.find(f=>f.name===name).maxLength,limit,name);
 }
 assert.match(forms['TXR-1101'].notes.map(n=>n.text).join(' '),/Compensation is negotiable/);
 assert.match(forms['TXR-1102'].notes.map(n=>n.text).join(' '),/not an executed tenant lease/);
 assert.ok(forms['TXR-1102'].fields.find(f=>f.name==='security_deposit').conditions.includes('preferences'));
});
test('generated module is current and imports without browser, auth, fetch or device SDKs',()=>{
 assert.equal(typeof globalThis.document,'undefined');for(const code of Object.keys(rules))for(const name of ['collect','prefill','validateTerms'])assert.equal(typeof rules[code][name],'function');
 const check=spawnSync('python3',['scripts/build_native_listing_questions.py','--check'],{cwd:new URL('../../',import.meta.url),encoding:'utf8'});assert.equal(check.status,0,check.stderr);
});
test('sale branch normalization and validation remain identical to web across negotiated and hidden terms',()=>{
 for(const fee_basis of ['percentage','flat','none'])for(const mls_filing of ['standard','delayed','none'])for(const built_before_1978 of ['yes','no','unanswered']){
  const input={...sale,fee_basis,fee_amount:'0',other_compensation:'Negotiated terms',mls_filing,mls_delay_days:'5',mls_delay_purpose:'Agreed reason',built_before_1978,hoa:'yes',request_hoa_information:'yes',agent_user_id:'untrusted',_for_signing:true};
  const actual=rules['TXR-1101'].collect(values(input));assert.deepEqual(actual,web['TXR-1101'].collect(values(input)));assert.equal(rules['TXR-1101'].validateTerms(actual),web['TXR-1101'].validateTerms(actual));assert.equal(actual.agreementData.fee_amount,fee_basis==='none'?'':'0');assert.equal('agent_user_id'in actual.agreementData,false);assert.equal('_for_signing'in actual.agreementData,false);
 }
});
test('lease disclosure, compensation and unagreed preference branches preserve web semantics',()=>{
 for(const built_before_1978 of ['yes','no','unanswered'])for(const include_rental_preferences of ['yes','no'])for(const animals of ['permitted','not_permitted','unspecified']){
  const input={...lease,built_before_1978,include_rental_preferences,animals,animal_deposit:'250',security_deposit:'1,000',yard:'tenant',yard_contractor:'stale',make_ready_limit:'900',make_ready_service_fee:'old',other_documents:'Separate report'};
  const actual=rules['TXR-1102'].collect(values(input));assert.deepEqual(actual,web['TXR-1102'].collect(values(input)));assert.equal(rules['TXR-1102'].validateTerms(actual),'');assert.ok(actual.agreementData.addenda.includes('B'));assert.equal(actual.agreementData.addenda.includes('C'),built_before_1978!=='no');assert.equal(actual.agreementData.make_ready_limit,'');
  if(include_rental_preferences==='no')assert.equal('security_deposit'in actual.agreementData,false);else{assert.equal(actual.agreementData.security_deposit,'1000');assert.equal(actual.agreementData.yard_contractor,'');assert.equal(actual.agreementData.animal_deposit,animals==='permitted'?'250':'');}
 }
});
test('saved prefill honors explicit blanks and does not overwrite party terms with office defaults',()=>{
 for(const code of Object.keys(rules)){const saved={client_names:['Existing QA'],agreement_data:{broker_notice_contacts:{email:''},fee_amount:'0'}};const context={noticeContacts:{email:'office@example.test'}};const before=clone(saved);assert.deepEqual(rules[code].prefill({seller_names:['Wrong party']},saved,context),web[code].prefill({seller_names:['Wrong party']},saved,context));assert.equal(rules[code].prefill(null,saved,context).broker_notice_email,'');assert.deepEqual(saved,before);}
});
function formFixture(code,answers){
 const controls=new Map(forms[code].fields.map(f=>[f.name,{value:answers[f.name]??f.initialValue,required:f.required,disabled:false}]));
 const lead={checked:(answers.addenda||[]).includes('C')},unit={textContent:''};const panels=new Map([...new Set(forms[code].fields.flatMap(f=>f.conditions))].map(name=>[name,{dataset:{condition:name},style:{},hidden:false,querySelectorAll:()=>[]} ]));
 return {controls,lead,panels,unit,form:{elements:{namedItem:name=>controls.get(name)},querySelector:selector=>selector==='[data-fee-unit]'?unit:lead,querySelectorAll:()=>[...panels.values()]}};
}
test('native conditions keep required MLS, make-ready, fee and preference branches synchronized',()=>{
 const saleUi=formFixture('TXR-1101',{...sale,fee_basis:'none',mls_filing:'none',built_before_1978:'yes'});conditions('TXR-1101',saleUi);assert.equal(saleUi.lead.checked,true);assert.equal(saleUi.panels.get('fee').hidden,true);assert.equal(saleUi.panels.get('internet').hidden,true);assert.equal(saleUi.controls.get('mls_delay_purpose').required,false);
 const leaseUi=formFixture('TXR-1102',{...lease,mls_filing:'delayed',make_ready:'landlord_pays',include_rental_preferences:'no'});conditions('TXR-1102',leaseUi);assert.equal(leaseUi.panels.get('preferences').hidden,true);assert.equal(leaseUi.panels.get('make_ready').hidden,false);assert.equal(leaseUi.controls.get('mls_delay_purpose').required,true);assert.equal(leaseUi.controls.get('make_ready_service_fee').required,true);assert.equal(leaseUi.controls.get('renewal_other').required,true);assert.throws(()=>conditions('TXR-9999',leaseUi),/supported/);
});

test('generation is portable across Windows line endings and refuses stale listing source',()=>{
 const dir=mkdtempSync(join(tmpdir(),'hof-listing-generation-'));
 try{
  for(const file of ['scripts/build_native_listing_questions.py','scripts/build_native_representation_questions.py','assets/txr1101-interview.js','assets/txr1102-interview.js','mobile/src/listing/web-listing-questions.generated.mjs']){
   const target=join(dir,file);mkdirSync(join(target,'..'),{recursive:true});writeFileSync(target,readFileSync(new URL('../../'+file,import.meta.url),'utf8').replace(/\r?\n/g,'\r\n'));
  }
  const check=()=>spawnSync('python3',['scripts/build_native_listing_questions.py','--check'],{cwd:dir,encoding:'utf8'});
  assert.equal(check().status,0);
  const file=join(dir,'assets/txr1101-interview.js');writeFileSync(file,readFileSync(file,'utf8').replace('Seller 1 full legal name','Seller first full legal name'));
  const stale=check();assert.equal(stale.status,1);assert.match(stale.stderr,/differ from the website/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
