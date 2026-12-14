import {WEB_LISTING_FORMS,WEB_LISTING_RULES,applyWebListingConditions} from './web-listing-questions.generated.mjs';
import {parseCalendarDate} from '../data/calendar-date.mjs';
const clone=value=>JSON.parse(JSON.stringify(value));
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function createSavedListingInterviewModel({agreement,userId}){
 if(agreement?.userId!==userId||!Object.hasOwn(WEB_LISTING_RULES,agreement.formCode)||agreement.canEdit!==true||agreement.documentId)throw Error('Open an editable owned listing first.');
 const initialValues=WEB_LISTING_RULES[agreement.formCode].prefill(null,{client_names:agreement.clientNames,agreement_data:agreement.answers},null);
 return createListingInterviewModel({formCode:agreement.formCode,userId,initialValues});
}

// This model owns only in-memory answers. Source authority, owned saves, request
// recovery and delivery belong to the server/runtime adapters, never this model.
export function createListingInterviewModel({formCode,userId,initialValues={}}){
 if(!uuid.test(userId||''))throw Error('Sign in again before opening a listing agreement.');
 if(!Object.hasOwn(WEB_LISTING_FORMS,formCode))throw Error('Choose a supported listing agreement.');
 if(!initialValues||typeof initialValues!=='object'||Array.isArray(initialValues))throw TypeError('Listing entries must be named answers.');
 const schema=clone(WEB_LISTING_FORMS[formCode]),rules=WEB_LISTING_RULES[formCode];
 const defaults=rules.prefill(null,null,null);
 let active=true,values={};
 const check=()=>{if(!active)throw Error('This listing interview is closed.');};
 for(const field of schema.fields){
  const input=!Object.hasOwn(initialValues,field.name)||initialValues[field.name]===undefined?clone(defaults[field.name]??field.initialValue):initialValues[field.name];
  if(field.type==='checkbox'){
   if(!Array.isArray(input)||input.some(v=>typeof v!=='string'))throw TypeError('Choose named listing document or financing options.');
   // Mirrors setting the existing DOM checkboxes from an owned saved row: implicit
   // lease flood/lead/other codes have no editable checkbox and are mapped below.
   values[field.name]=field.options.filter(option=>input.includes(option.value)).map(option=>option.value);
  }else{
   if(!['string','number'].includes(typeof input)||typeof input==='number'&&!Number.isFinite(input))throw TypeError('Use a text or number listing answer.');
   values[field.name]=String(input);
  }
 }
 function evaluate(){
  check();
  const controls=new Map(schema.fields.map(field=>[field.name,{value:values[field.name],required:field.required,disabled:false}]));
  const boxes=new Map(schema.fields.filter(f=>f.type==='checkbox').map(field=>[field.name,field.options.map(option=>({value:option.value,checked:values[field.name].includes(option.value)}))]));
  const panels=new Map([...new Set(schema.fields.flatMap(f=>f.conditions))].map(name=>[name,{
   dataset:{condition:name},hidden:false,style:{},querySelectorAll:()=>schema.fields.filter(f=>f.conditions.includes(name)).map(f=>controls.get(f.name))
  }]));
  const feeUnit={textContent:''};
  const form={
   elements:{namedItem:name=>{if(!controls.has(name))throw Error('A canonical listing question is unavailable.');return controls.get(name);}},
   querySelector(selector){
    if(selector==='[data-fee-unit]')return feeUnit;
    if(selector==='[name="addenda"][value="C"]'){
     const lead=boxes.get('addenda')?.find(box=>box.value==='C');if(lead)return lead;
    }
    throw Error('A canonical listing control is unavailable.');
   },
   querySelectorAll(selector){if(selector==='[data-condition]')return [...panels.values()];throw Error('A canonical listing condition is unavailable.');}
  };
  applyWebListingConditions(formCode,{form});
  for(const [name,options]of boxes)values[name]=options.filter(option=>option.checked).map(option=>option.value);
  const fields=schema.fields.map(field=>{
   const control=controls.get(field.name),visible=field.conditions.every(name=>!panels.get(name).hidden);
   return {...clone(field),value:clone(values[field.name]),required:Boolean(control.required),visible,disabled:!visible,help:field.name==='fee_amount'&&visible?feeUnit.textContent:''};
  });
  const notes=schema.notes.filter(note=>note.conditions.every(name=>!panels.get(name).hidden)).map(clone);
  return {fields,notes};
 }
 function steps(){
  const {fields,notes}=evaluate();
  return schema.steps.map(step=>({...step,fields:fields.filter(field=>field.step===step.id&&field.visible),notes:notes.filter(note=>note.step===step.id)}));
 }
 function payload(){
  const fields=new Map(evaluate().fields.map(field=>[field.name,field]));
  return rules.collect({
   get(name){const field=fields.get(name);return field?.visible&&field.type!=='checkbox'?field.value:null;},
   getAll(name){const field=fields.get(name);return field?.visible&&field.type==='checkbox'?[...field.value]:[];}
  });
 }
 function validate(stepId){
  const step=steps().find(item=>item.id===stepId);if(!step)throw Error('Choose an available listing step.');
  const errors={};
  for(const field of step.fields){
   if(field.type==='checkbox'){
    if(field.required&&!field.value.length)errors[field.name]='Choose an available option.';
    continue;
   }
   const value=field.value.trim();
   if(field.required&&!value)errors[field.name]=`Complete ${field.label.toLowerCase()}.`;
   else if(value&&field.options&&!field.options.some(option=>option.value===value))errors[field.name]='Choose an available option.';
   else if(field.maxLength&&field.value.length>field.maxLength)errors[field.name]=`Keep this answer within ${field.maxLength} characters.`;
   else if(value&&field.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))errors[field.name]='Enter a valid email address.';
   else if(value&&field.type==='date'&&!parseCalendarDate(value))errors[field.name]='Choose a valid date.';
  }
  return errors;
 }
 function validateAll(){
  for(const step of steps()){const errors=validate(step.id);if(Object.keys(errors).length)return {stepId:step.id,errors};}
  const error=rules.validateTerms(payload());
  return error?{stepId:schema.steps.at(-1).id,errors:{_form:error}}:null;
 }
 evaluate();
 let baseline=JSON.stringify(values);
 return Object.freeze({
  formCode,userId,title:schema.title,
  isDirty(){evaluate();return JSON.stringify(values)!==baseline;},
  getSteps:steps,
  getFields:()=>evaluate().fields.filter(field=>field.visible),
  getNotices:stepId=>evaluate().notes.filter(note=>stepId===undefined||note.step===stepId),
  getValues(){evaluate();return clone(values);},
  set(name,input){
   check();const field=schema.fields.find(item=>item.name===name);if(!field)throw Error('Choose an available listing question.');
   if(field.type==='checkbox'){
    if(!Array.isArray(input)||input.some(value=>typeof value!=='string'||!field.options.some(option=>option.value===value))||new Set(input).size!==input.length)throw Error('Choose available listing options once.');
    values[name]=[...input];
   }else{
    if(!['string','number'].includes(typeof input)||typeof input==='number'&&!Number.isFinite(input))throw Error('Use a text or number listing answer.');
    values[name]=String(input);
   }
   evaluate();
  },
  validate,validateAll,
  collect(){check();const validation=validateAll();if(validation)throw Object.assign(Error('Review the required listing entries.'),{validation});return payload();},
  getRequestedDocuments(){return payload().agreementData.addenda.map(code=>({code,label:rules.documentChoices.find(([value])=>value===code)?.[1]||code}));},
  dispose(){active=false;values={};baseline='';}
 });
}
