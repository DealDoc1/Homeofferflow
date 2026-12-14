import {amendmentQuestionSnapshot} from './amendment-question-binding.mjs';
import {WEB_AMENDMENT} from './web-amendment-questions.generated.mjs';
import {parseCalendarDate} from '../data/calendar-date.mjs';
import {validatedGoogleAddressParts} from '../representation/native-client-address.mjs';
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const money=value=>/^\d{1,9}(?:\.\d{1,2})?$/.test(value.trim().replaceAll(',',''));
const percent=value=>{const raw=value.trim().replaceAll('%','');return /^\d{1,3}(?:\.\d{1,3})?$/.test(raw)&&Number(raw)<=100;};
const clone=value=>JSON.parse(JSON.stringify(value));
export function createAmendmentInterviewModel({userId,initialValues={}}){
 if(!uuid(userId))throw TypeError('An owned amendment interview is required.');
 let active=true,values=amendmentQuestionSnapshot(initialValues).values;
 const check=()=>{if(!active)throw Error('The amendment interview is closed.');};
 const baseline=JSON.stringify(values);
 const snapshot=()=>{check();return amendmentQuestionSnapshot(values);};
 const steps=()=>{
  const s=snapshot(),fields=s.fields;
  return [{id:'parties',title:'Property and parties',fields:fields.filter(f=>['propertyAddress','buyerOne','buyerTwo','sellerOne','sellerTwo'].includes(f.name))},
   {id:'changes',title:'What needs to change?',fields:fields.filter(f=>f.choiceValue)},
   ...s.panels.filter(p=>!p.hidden).map(p=>({id:p.id,title:p.title+(p.id==='sales_price'?` — ${s.priceTotalText}`:''),fields:fields.filter(f=>f.panel===p.id&&!f.disabled)})),
   {id:'confirmation',title:'Review confirmation',fields:fields.filter(f=>f.name==='amendmentReviewAcknowledgment')},
   {id:'review',title:'Review amendment',fields:[]}];
 };
 const validate=id=>{
  const step=steps().find(s=>s.id===id);if(!step)throw TypeError('Choose a current amendment step.');const errors={};
  for(const f of step.fields){
   if(f.disabled||f.hidden)continue;
   if(f.required&&(f.type==='checkbox'?!f.value:!f.value.trim()))errors[f.name]=`Complete ${f.label.replace(/[.:?]$/,'')}.`;
   if(f.type!=='checkbox'&&f.maxLength&&[...f.value.trim()].length>f.maxLength)errors[f.name]=`Keep this entry within ${f.maxLength} characters.`;
   if(f.value&&f.type==='date'&&!parseCalendarDate(f.value))errors[f.name]='Enter a valid calendar date.';
   if(f.value&&f.options&&!f.options.some(option=>option.value===f.value))errors[f.name]='Choose an available option.';
   if(f.value&&f.inputMode==='decimal'){
    const party=f.name.startsWith('seller')?'seller':'buyer';
    const valid=f.name.endsWith('SettlementValue')&&values[party+'SettlementType']==='percent'?percent(f.value):money(f.value);
    if(!valid)errors[f.name]='Enter a valid agreed amount or percentage.';
   }
  }
  if(id==='parties'){
   const names=['buyerOne','buyerTwo','sellerOne','sellerTwo'].map(name=>[name,values[name].trim().toLowerCase()]).filter(([,name])=>name);
   const seen=new Map();for(const [key,name]of names){if(seen.has(name)){errors[key]=errors[seen.get(name)]='List each Buyer or Seller only once.';}else seen.set(name,key);}
  }
  if(id==='changes'&&!WEB_AMENDMENT.changeChoices.some(([code])=>values['amendmentChange:'+code]))errors['amendmentChange:sales_price']='Choose at least one agreed contract change.';
  if(id==='settlement_expenses'&&!values.sellerSettlementIncluded&&!values.buyerSettlementIncluded)errors.sellerSettlementIncluded='Choose the Seller or Buyer settlement expense change.';
  return errors;
 };
 const validateAll=()=>{for(const step of steps()){const errors=validate(step.id);if(Object.keys(errors).length)return {stepId:step.id,errors};}return null;};
 return Object.freeze({userId,formCode:WEB_AMENDMENT.formCode,title:WEB_AMENDMENT.title,introduction:WEB_AMENDMENT.introduction,getSteps:steps,
  getValues:()=>{check();return clone(values);},isDirty:()=>{check();return JSON.stringify(values)!==baseline;},validate,validateAll,
  dispose(){active=false;values={};},
  set(name,value){
   const f=snapshot().fields.find(field=>field.name===name);if(!f||f.disabled)throw TypeError('Choose an enabled amendment control.');
   if(f.type==='checkbox'?typeof value!=='boolean':typeof value!=='string')throw TypeError('Use the amendment control value.');
   values=amendmentQuestionSnapshot({...values,[name]:value}).values;
  },
  setAddressSelection(selection){check();validatedGoogleAddressParts(selection);if([...selection.formattedAddress].length>400)throw TypeError('Review the complete property address.');values.propertyAddress=selection.formattedAddress;},
  collect(){
   const validation=validateAll();if(validation)throw Object.assign(Error('Complete the highlighted amendment entries.'),{code:'amendment_answers_invalid',customerSafe:true,validation});
   const names=side=>[values[side+'One'],values[side+'Two']].map(value=>value.trim()).filter(Boolean);
   const buyerNames=names('buyer'),sellerNames=names('seller');
   const settlement=side=>values[side+'SettlementIncluded']?{type:values[side+'SettlementType'],value:values[side+'SettlementValue']}:{type:'',value:''};
   return {clientNames:[...buyerNames,...sellerNames],propertyAddress:values.propertyAddress,buyerNames,sellerNames,
    changes:WEB_AMENDMENT.changeChoices.filter(([code])=>values['amendmentChange:'+code]).map(([code])=>code),
    ...Object.fromEntries(['priceCash','priceFinancing','repairsText','closingDate','sellerExpense','lenderRepairSeller','lenderRepairBuyer','optionFee','optionExtensionDate','buyerApprovalDate','otherModifications'].map(key=>[key,values[key]])),
    settlementExpenses:{seller:settlement('seller'),buyer:settlement('buyer')},optionFeeCredited:values.optionFeeCredited==='yes',amendmentReviewAcknowledgment:values.amendmentReviewAcknowledgment};
  }
 });
}
