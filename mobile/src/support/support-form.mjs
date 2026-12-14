import {WEB_SUPPORT_FIELDS as fields} from './web-support-fields.generated.mjs';
import {buildSupportSubmission} from '../api/native-support.mjs';
export const emptySupportForm=()=>({issueType:'bug',message:'',transaction:'',formName:'',scenario:'',anonymized:false,useful:'',concern:'',missing:'',disclaimer:'',overclaiming:'',disposition:''});
const choice=(options,value)=>options.some(o=>o.value===value);
export function supportFormErrors(form){
 const errors={};if(!choice(fields.topics,form.issueType))errors.issueType='Choose a support topic.';
 if(!form.message.trim())errors.message='Enter a short description.';
 if(form.issueType==='missing_addendum'){
  if(!choice(fields.transactions,form.transaction))errors.transaction='Choose the transaction type.';
  if(!form.formName.trim()||Array.from(form.formName).length>160)errors.formName='Name the form or workflow you need (up to 160 characters).';
 }
 if(form.issueType==='ai_review'){
  if(!choice(fields.scenarios,form.scenario))errors.scenario='Choose the documented calibration scenario.';
  if(form.anonymized!==true)errors.anonymized='Confirm that this calibration note is anonymized.';
  for(const f of fields.structured)if(f.options.length?!choice(f.options,form[f.name]):!form[f.name].trim())errors[f.name]='Complete this calibration review field.';
 }
 if(!Object.keys(errors).length){try{buildSupportSubmission({...supportFormPayload(form),requestId:'11111111-1111-4111-8111-111111111111'});}catch{errors.message='Keep the complete request within 4,000 characters and shorten long notes if needed.';}}
 return errors;
}
export function supportFormPayload(form){
 const message=form.message.trim();
 const composed=form.issueType==='missing_addendum'?[`Form request: ${form.formName.trim()}`,`Transaction: ${form.transaction}`,`Needed for: ${message}`].join('\n'):form.issueType==='ai_review'?[
  message?`Reviewer summary: ${message}`:'',`Useful: ${form.useful.trim()}`,`Misleading or unsafe: ${form.concern.trim()}`,`Insufficient or missing: ${form.missing.trim()}`,`Disclaimer remained clear: ${form.disclaimer}`,`Implied acceptance, valuation, legal advice, or broker direction: ${form.overclaiming}`,`Reviewer disposition: ${form.disposition}`
 ].filter(Boolean).join('\n'):message;
 return{issueType:form.issueType,message:composed,...(form.issueType==='ai_review'?{anonymized:form.anonymized,calibrationScenario:form.scenario}:{})};
}
