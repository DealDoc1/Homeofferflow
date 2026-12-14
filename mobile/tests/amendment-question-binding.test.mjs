import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {WEB_AMENDMENT,bindWebAmendmentConditions} from '../src/amendment/web-amendment-questions.generated.mjs';
import {amendmentQuestionSnapshot} from '../src/amendment/amendment-question-binding.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const field=(snapshot,name)=>snapshot.fields.find(row=>row.name===name);

test('generated amendment questions and exact condition function remain synchronized to the actual web asset',()=>{
 execFileSync(process.env.HOF_PYTHON||'python3',['scripts/build_native_amendment_questions.py','--check'],{cwd:root,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
 const source=readFileSync(new URL('../../assets/trec-39-11-amendment.js',import.meta.url),'utf8');
 assert.equal(WEB_AMENDMENT.sourceSha256,createHash('sha256').update(source).digest('hex'));
 assert.equal(bindWebAmendmentConditions.toString(),source.match(/  function bindConditionalFields\(form\) \{[\s\S]*?\n  \}/)[0].trim());
 assert.equal(WEB_AMENDMENT.fields.length,34);assert.equal(new Set(WEB_AMENDMENT.fields.map(x=>x.name)).size,34);assert.equal(WEB_AMENDMENT.changeChoices.length,10);assert.equal(WEB_AMENDMENT.panels.length,9);
});

test('blank initial state has no agreed changes or acknowledgements preselected and hides every conditional panel',()=>{
 const result=amendmentQuestionSnapshot();
 assert.ok(result.panels.every(panel=>panel.hidden));assert.ok(result.fields.filter(x=>x.type==='checkbox').every(x=>x.value===false));
 assert.equal(field(result,'optionFeeCredited').value,'');assert.deepEqual(field(result,'optionFeeCredited').options.map(x=>x.value),['yes','no']);
 assert.equal(result.priceTotalText,'$0.00');assert.match(result.introduction,/does not choose or draft terms/);
});

test('each canonical change exposes only its own question panel and required visible terms',()=>{
 for(const [choice]of WEB_AMENDMENT.changeChoices){
  const result=amendmentQuestionSnapshot({['amendmentChange:'+choice]:true});
  assert.deepEqual(result.panels.filter(x=>!x.hidden).map(x=>x.id),choice==='option_waiver'?[]:[choice]);
  for(const row of result.fields.filter(x=>x.requiredWhenVisible))assert.equal(row.required,row.panel===choice,row.name);
 }
});

test('extension and waiver use the web mutual-exclusion and disabled-choice behavior exactly',()=>{
 let result=amendmentQuestionSnapshot({'amendmentChange:option_extension':true});
 assert.equal(field(result,'amendmentChange:option_waiver').disabled,true);assert.equal(field(result,'amendmentChange:option_extension').disabled,false);
 result=amendmentQuestionSnapshot({'amendmentChange:option_waiver':true});assert.equal(field(result,'amendmentChange:option_extension').disabled,true);
 result=amendmentQuestionSnapshot({'amendmentChange:option_extension':true,'amendmentChange:option_waiver':true});assert.equal(result.values['amendmentChange:option_extension'],true);assert.equal(result.values['amendmentChange:option_waiver'],false);
});

test('settlement type and value are enabled/required only for each explicitly selected party',()=>{
 for(const party of ['seller','buyer']){
  const values={'amendmentChange:settlement_expenses':true,[party+'SettlementIncluded']:true},result=amendmentQuestionSnapshot(values);
  for(const side of ['seller','buyer'])for(const suffix of ['SettlementType','SettlementValue']){
   const row=field(result,side+suffix);assert.equal(row.disabled,side!==party);assert.equal(row.required,side===party);
  }
 }
 const inactive=amendmentQuestionSnapshot({sellerSettlementIncluded:true});assert.equal(field(inactive,'sellerSettlementType').required,false);assert.equal(field(inactive,'sellerSettlementType').hidden,true);
});

test('the actual web price calculator handles comma-formatted amounts and cents without inventing stored terms',()=>{
 const result=amendmentQuestionSnapshot({'amendmentChange:sales_price':true,priceCash:'125,000.25',priceFinancing:'374,999.75'});
 assert.equal(result.priceTotalText,'$500,000.00');assert.equal(result.values.priceCash,'125,000.25');assert.equal(Object.hasOwn(result.values,'priceTotal'),false);
});

test('snapshots preserve entered Unicode/long text and inactive values without mutating caller or canonical questions',()=>{
 const before=JSON.stringify(WEB_AMENDMENT),values={repairsText:'  Café 李 — '+('Agreed factual repair. '.repeat(70)),otherModifications:'Exact client-entered facts.',sellerSettlementValue:'250.25'};
 const result=amendmentQuestionSnapshot(values);assert.equal(result.values.repairsText,values.repairsText);assert.equal(result.values.otherModifications,values.otherModifications);assert.equal(field(result,'repairsText').hidden,true);
 result.fields.find(x=>x.options)?.options.push({value:'untrusted',label:'Untrusted'});assert.equal(JSON.stringify(WEB_AMENDMENT),before);assert.equal(Object.keys(values).length,3);
});

test('authority, storage, unknown controls and object-valued entries cannot enter the question binding',()=>{
 for(const value of [null,[],{agent_user_id:'untrusted'},{formSourceId:'untrusted'},{priceCash:{}},{amendmentReviewAcknowledgment:'yes'},{'amendmentChange:other':'true'}])assert.throws(()=>amendmentQuestionSnapshot(value));
});
