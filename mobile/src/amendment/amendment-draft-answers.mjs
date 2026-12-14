import {createAmendmentInterviewModel} from './amendment-interview-model.mjs';
import {WEB_AMENDMENT} from './web-amendment-questions.generated.mjs';
export const AMENDMENT_ANSWER_KEYS=Object.freeze(['propertyAddress','buyerNames','sellerNames','changes','priceCash','priceFinancing','repairsText','closingDate','sellerExpense','settlementExpenses','lenderRepairSeller','lenderRepairBuyer','optionFee','optionExtensionDate','optionFeeCredited','buyerApprovalDate','otherModifications','amendmentReviewAcknowledgment']);
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const clone=x=>JSON.parse(JSON.stringify(x));
const ordered=x=>Array.isArray(x)?x.map(ordered):plain(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
const invalid=()=>Object.assign(Error('Review the amendment answers, parties and acknowledgements.'),{code:'standalone_answers_invalid',customerSafe:true});
function valuesFrom(copy){
 const names=new Set(WEB_AMENDMENT.changeChoices.map(([code])=>code));
 if(!plain(copy)||Object.keys(copy).sort().join(',')!==['clientNames',...AMENDMENT_ANSWER_KEYS].sort().join(','))throw invalid();
 for(const name of ['buyerNames','sellerNames'])if(!Array.isArray(copy[name])||copy[name].length<1||copy[name].length>2||copy[name].some(v=>typeof v!=='string'))throw invalid();
 if(!Array.isArray(copy.clientNames)||JSON.stringify(copy.clientNames)!==JSON.stringify([...copy.buyerNames,...copy.sellerNames]))throw invalid();
 if(!Array.isArray(copy.changes)||!copy.changes.length||copy.changes.length>10||new Set(copy.changes).size!==copy.changes.length||copy.changes.some(code=>!names.has(code))||copy.changes.includes('option_extension')&&copy.changes.includes('option_waiver'))throw invalid();
 if(typeof copy.optionFeeCredited!=='boolean'||typeof copy.amendmentReviewAcknowledgment!=='boolean')throw invalid();
 if(!plain(copy.settlementExpenses)||Object.keys(copy.settlementExpenses).sort().join(',')!=='buyer,seller')throw invalid();
 const values={};
 for(const key of AMENDMENT_ANSWER_KEYS)if(!['buyerNames','sellerNames','changes','settlementExpenses','optionFeeCredited'].includes(key)){
  if(key!=='amendmentReviewAcknowledgment'&&(typeof copy[key]!=='string'||copy[key].length>8192))throw invalid();values[key]=copy[key];
 }
 for(const side of ['buyer','seller']){
  values[side+'One']=copy[side+'Names'][0];values[side+'Two']=copy[side+'Names'][1]||'';
  const item=copy.settlementExpenses[side];if(!plain(item)||Object.keys(item).sort().join(',')!=='type,value'||typeof item.type!=='string'||typeof item.value!=='string'||item.value.length>100||!['','amount','percent'].includes(item.type)||!item.type&&item.value!=='')throw invalid();
  values[side+'SettlementIncluded']=item.type!=='';values[side+'SettlementType']=item.type;values[side+'SettlementValue']=item.value;
 }
 for(const code of names)values['amendmentChange:'+code]=copy.changes.includes(code);
 values.optionFeeCredited=copy.optionFeeCredited?'yes':copy.changes.includes('option_extension')?'no':'';
 return values;
}
export function copyAmendmentDraftAnswers(input){
 let model;
 try{
  // Validation-only UUID. It confers no identity and never enters an API body.
  model=createAmendmentInterviewModel({userId:'00000000-0000-4000-8000-000000000001',initialValues:valuesFrom(input)});
  const result=model.collect();
  // Inactive option credit is not a printed term; retain the input boolean for
  // request fingerprint parity while server projection normalizes inactive terms.
  result.optionFeeCredited=input.optionFeeCredited;
  if(JSON.stringify(ordered(result))!==JSON.stringify(ordered(input)))throw invalid();
  return clone(result);
 }catch{throw invalid();}finally{model?.dispose();}
}
export function createSavedAmendmentInterviewModel({agreement,userId}){
 if(agreement?.userId!==userId||agreement.formCode!=='TREC-39-11'||agreement.canEdit!==true||agreement.documentId||agreement.deliveryReserved)throw invalid();
 const copy=canonicalAmendmentDraftAnswers({clientNames:agreement.clientNames,...agreement.answers});
 return createAmendmentInterviewModel({userId,initialValues:valuesFrom(copy)});
}

export function canonicalAmendmentDraftAnswers(input){
 const copy=copyAmendmentDraftAnswers(input),selected=new Set(copy.changes);
 const sections={sales_price:['priceCash','priceFinancing'],repairs:['repairsText'],closing_date:['closingDate'],seller_expense:['sellerExpense'],lender_repairs:['lenderRepairSeller','lenderRepairBuyer'],option_extension:['optionFee','optionExtensionDate','optionFeeCredited'],buyer_approval_date:['buyerApprovalDate'],other:['otherModifications']};
 for(const [section,keys]of Object.entries(sections))if(!selected.has(section))for(const key of keys)if(copy[key]!== (key==='optionFeeCredited'?false:''))throw invalid();
 if(!selected.has('settlement_expenses')&&Object.values(copy.settlementExpenses).some(item=>item.type!==''||item.value!==''))throw invalid();
 for(const key of ['priceCash','priceFinancing','sellerExpense','lenderRepairSeller','lenderRepairBuyer','optionFee'])if(copy[key]!==copy[key].trim().replaceAll(',',''))throw invalid();
 for(const key of ['propertyAddress','repairsText','otherModifications'])if(copy[key]!==copy[key].trim())throw invalid();
 for(const item of Object.values(copy.settlementExpenses))if(item.value!==item.value.trim().replaceAll(item.type==='percent'?'%':',',''))throw invalid();
 return copy;
}
