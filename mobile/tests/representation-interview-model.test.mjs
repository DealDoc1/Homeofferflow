import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRepresentationInterviewModel as create} from '../src/representation/representation-interview-model.mjs';
import {WEB_REPRESENTATION_FORMS as forms} from '../src/representation/web-representation-questions.generated.mjs';
import {buildRepresentationCreate} from '../src/api/representation-drafts.mjs';
import {owner,sourceId,requestId,packetOptions} from './helpers/representation-fixtures.mjs';
import {interviewValues as values} from './helpers/representation-fixtures.mjs';

test('dirty detection includes ordinary answers and packet choices without treating availability refresh as an edit',()=>{
 for(const formCode of ['TXR-1501','TXR-1507']){
  const m=create({formCode,userId:owner,initialValues:values,packetOptions:packetOptions()});
  assert.equal(m.isDirty(),false);m.getFields();m.getSteps();assert.equal(m.isDirty(),false);
  m.set('clientOne','Retained client');assert.equal(m.isDirty(),true);
  m.set('clientOne',values.clientOne);assert.equal(m.isDirty(),false);
  m.set('includeAgentIabs',true);assert.equal(m.isDirty(),true);
  m.set('includeAgentIabs',false);assert.equal(m.isDirty(),false);
  const next=packetOptions();next.iabs.updatedAt='new';m.setPacketOptions(next);assert.equal(m.isDirty(),false);
  m.dispose();assert.throws(()=>m.isDirty(),/closed/);
 }
});
const model=(code='TXR-1507',initialValues={})=>create({formCode:code,userId:owner,initialValues});
test('generated metadata and exact web conditional functions stay synchronized with current source',()=>{execFileSync('python3',['scripts/build_native_representation_questions.py','--check'],{cwd:new URL('../../',import.meta.url)});assert.equal(forms['TXR-1507'].fields.length,14);assert.equal(forms['TXR-1501'].fields.length,20);});
test('fresh interviews invent no names, dates, compensation or service/signer choices',()=>{for(const code of Object.keys(forms)){const m=model(code);assert.ok(Object.values(m.getValues()).every(value=>value===''));assert.equal(m.validateAll().stepId,'clients');assert.throws(()=>m.collect());}});
test('every canonical question appears in the native step map across its relevant branches',()=>{for(const code of Object.keys(forms)){const m=model(code,values),seen=new Set(m.getFields().map(f=>f.name));if(code==='TXR-1507'){m.set('serviceLevel','showing_services');for(const f of m.getFields())seen.add(f.name);}assert.deepEqual([...seen].sort(),forms[code].fields.map(f=>f.name).sort());}});
test('showing-only hides full-service terms, retains edits for switching back and emits disabled terms as null',()=>{const m=model('TXR-1507',values);m.set('serviceLevel','showing_services');m.set('showingFee',0);assert.equal(m.getValues().showingFee,'0');assert.equal(m.getFields().some(f=>f.name==='purchasePercentage'),false);assert.equal(m.getSteps().some(s=>s.id==='compensation'),false);const data=m.collect();assert.equal(data.showingFee,'0');assert.equal(data.intermediary,null);assert.ok(Object.values(data.compensation).every(v=>v===null));m.set('serviceLevel','full_services');assert.equal(m.getValues().purchasePercentage,'2.5');assert.equal(m.getFields().find(f=>f.name==='intermediary').required,true);});
test('service choices and retainer visibility/required state use the exact canonical callbacks',()=>{const short=model('TXR-1507',values);short.set('serviceLevel','showing_services');short.set('showingFee','');assert.ok(short.validate('services').showingFee);const long=model('TXR-1501',values);assert.equal(long.getFields().find(f=>f.name==='retainerTreatment').required,true);long.set('retainerAmount','');assert.equal(long.getValues().retainerTreatment,'');assert.equal(long.getFields().some(f=>f.name==='retainerTreatment'),false);long.set('retainerAmount',0);assert.ok(long.validate('compensation').retainerTreatment);});
test('native collected inputs cover full existing short/long DTOs without private authority fields',()=>{for(const code of Object.keys(forms)){const m=model(code,{...values,user_id:'PRIVATE',status:'sent'});assert.equal(m.validateAll(),null);const body=buildRepresentationCreate(code,sourceId,requestId,m.collect());assert.equal(body.clientNames[0],'QA Client 李');assert.equal(body.compensation.purchaseFlatFee,'0');assert.equal(body.clientAddress,code==='TXR-1501'?'1 QA Road':undefined);assert.doesNotMatch(JSON.stringify(body),/PRIVATE/);}});
test('required, maximum length, available enum, email and real-calendar checks guide individual steps',()=>{const m=model('TXR-1501',values);m.set('clientOne','x'.repeat(181));assert.ok(m.validate('clients').clientOne);m.set('clientOne','QA Client');m.set('clientEmail','bad');assert.ok(m.validate('clients').clientEmail);m.set('clientEmail','qa@example.test');m.set('termStart','2027-02-30');assert.ok(m.validate('terms').termStart);m.set('termStart','2028-02-29');assert.equal(m.validate('terms').termStart,undefined);m.set('signerPlan','unknown');assert.ok(m.validate('signers').signerPlan);});
test('financial/legal interpretation stays server-owned rather than inventing client rules',()=>{const m=model('TXR-1507',values);m.set('purchasePercentage','awaiting broker approval');assert.equal(m.validateAll(),null);assert.equal(m.collect().compensation.purchasePercentage,'awaiting broker approval');});
test('model snapshots are isolated, unknown authority fields cannot be edited and disposal blocks private reads',()=>{const original={...values},m=model('TXR-1507',original),other=model('TXR-1507');m.set('clientOne','Changed');assert.equal(original.clientOne,'QA Client 李');assert.equal(other.getValues().clientOne,'');const read=m.getFields();read[0].value='Mutated';assert.equal(m.getValues().clientOne,'Changed');assert.throws(()=>m.set('user_id','other'));m.dispose();assert.throws(()=>m.getValues(),/closed/);assert.throws(()=>m.collect(),/closed/);});
