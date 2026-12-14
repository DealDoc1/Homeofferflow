import {amendmentValues} from './helpers/amendment-interview-values.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createAmendmentInterviewModel} from '../src/amendment/amendment-interview-model.mjs';
import {WEB_AMENDMENT} from '../src/amendment/web-amendment-questions.generated.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function model(changes=['repairs']){return createAmendmentInterviewModel({userId:owner,initialValues:{...amendmentValues,...Object.fromEntries(changes.map(code=>['amendmentChange:'+code,true]))}});}
const root=fileURLToPath(new URL('../../',import.meta.url));
function server(answers){return JSON.parse(execFileSync(process.env.HOF_PYTHON||'python3',['-c',`import json,sys
from tests.test_txr1101_api import api
value=json.load(sys.stdin)
print(json.dumps(api._parse_trec_39_11_draft({'formCode':'TREC-39-11','formSourceId':'11111111-1111-4111-8111-111111111111',**value})))`],{cwd:root,input:JSON.stringify(answers),encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));}

test('all ten selected change branches collect answers accepted by the actual shared server parser',()=>{
 const answers=WEB_AMENDMENT.changeChoices.map(([code])=>model([code]).collect());
 const script=`import json,sys
from tests.test_txr1101_api import api
print(json.dumps([api._parse_trec_39_11_draft({'formCode':'TREC-39-11','formSourceId':'11111111-1111-4111-8111-111111111111',**value}) for value in json.load(sys.stdin)]))`;
 const parsed=JSON.parse(execFileSync(process.env.HOF_PYTHON||'python3',['-c',script],{cwd:root,input:JSON.stringify(answers),encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));
 assert.equal(parsed.length,10);for(let i=0;i<parsed.length;i++){assert.deepEqual(parsed[i].agreement_data.changes,answers[i].changes);assert.equal(parsed[i].client_names.length,4);}
});

test('combined amendments preserve exact entered text, all four parties, zero amounts, percent precision and explicit No',()=>{
 const m=model(WEB_AMENDMENT.changeChoices.map(([code])=>code).filter(code=>code!=='option_waiver')),answers=m.collect(),parsed=server(answers);
 assert.equal(parsed.agreement_data.sales_price.total,'500000.00');assert.equal(parsed.agreement_data.repairs_text,amendmentValues.repairsText);assert.equal(parsed.agreement_data.option_extension.credited,false);assert.equal(parsed.agreement_data.settlement_expenses.buyer.value,'0.125');assert.equal(parsed.agreement_data.seller_expense,'0');assert.match(m.getSteps().find(s=>s.id==='sales_price').title,/\$500,000.00/);
});

test('initial/legal choices stay blank and only selected change steps enter the interview or review',()=>{
 const m=createAmendmentInterviewModel({userId:owner});assert.deepEqual(m.getSteps().map(s=>s.id),['parties','changes','confirmation','review']);assert.equal(m.getValues().amendmentReviewAcknowledgment,false);assert.equal(m.getValues().optionFeeCredited,'');assert.equal(m.isDirty(),false);
 const chosen=model(['repairs']);assert.deepEqual(chosen.getSteps().map(s=>s.id),['parties','changes','repairs','confirmation','review']);chosen.set('amendmentChange:repairs',false);assert.equal(chosen.getValues().repairsText,amendmentValues.repairsText);assert.ok(chosen.validate('changes')['amendmentChange:sales_price']);assert.throws(()=>chosen.collect(),{code:'amendment_answers_invalid'});
});

test('disabled extension/waiver and inactive settlement inputs cannot change and do not enter review',()=>{
 const m=model(['option_extension','settlement_expenses']);assert.throws(()=>m.set('amendmentChange:option_waiver',true));m.set('amendmentChange:option_extension',false);m.set('amendmentChange:option_waiver',true);assert.ok(!m.getSteps().some(s=>s.id==='option_extension'));
 m.set('buyerSettlementIncluded',false);assert.throws(()=>m.set('buyerSettlementValue','55'));assert.equal(m.getValues().buyerSettlementValue,'0.125');assert.ok(!m.getSteps().find(s=>s.id==='settlement_expenses').fields.some(f=>f.name==='buyerSettlementValue'));assert.deepEqual(m.collect().settlementExpenses.buyer,{type:'',value:''});
});

test('calendar, amount, percentage, names, lengths and acknowledgement validation stay explicit',()=>{
 for(const [change,key,value]of [['closing_date','closingDate','2027-02-29'],['sales_price','priceCash','-1'],['sales_price','priceFinancing','1000000000'],['seller_expense','sellerExpense','1.001'],['settlement_expenses','buyerSettlementValue','100.001'],['other','otherModifications','x'.repeat(3001)]]){
  const m=model([change]);m.set(key,value);assert.ok(m.validateAll(),key);assert.throws(()=>m.collect(),{code:'amendment_answers_invalid'});
 }
 const m=model();m.set('buyerTwo','Seller QA');assert.ok(m.validate('parties').buyerTwo);m.set('buyerTwo','Buyer Two QA');m.set('amendmentReviewAcknowledgment',false);assert.ok(m.validate('confirmation').amendmentReviewAcknowledgment);
});

test('Google address selection and stable snapshots use shared address validation without changing entered terms',()=>{
 const m=model();const before=m.getValues();assert.throws(()=>m.setAddressSelection({formattedAddress:'Unverified'}));assert.equal(m.getValues().propertyAddress,before.propertyAddress);
 m.setAddressSelection({formattedAddress:'3 Fictional QA Road, Dallas, TX',components:[]});assert.equal(m.getValues().propertyAddress,'3 Fictional QA Road, Dallas, TX');assert.equal(m.isDirty(),true);
 const copy=m.getValues();copy.repairsText='mutated';assert.equal(m.getValues().repairsText,amendmentValues.repairsText);assert.throws(()=>m.set('signwellDocumentId','untrusted'));
});
