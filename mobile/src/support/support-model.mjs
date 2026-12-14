import {emptySupportForm,supportFormErrors,supportFormPayload} from './support-form.mjs';
import {WEB_SUPPORT_FIELDS} from './web-support-fields.generated.mjs';
export function createSupportModel({userId,isCurrent,createRequestId,expectedId,services,onDispose=()=>{}}){
 let active=true,busy=false,catalog=null,pendingId=null,form=emptySupportForm(),receipt=null;
 let state={phase:'idle',errors:{},error:null,recovered:false,recoveryCleared:false};const listeners=new Set();
 const current=()=>active&&isCurrent(),copy=v=>JSON.parse(JSON.stringify(v)),dirty=()=>JSON.stringify(form)!==JSON.stringify(emptySupportForm());
 const snapshot=()=>current()?{...state,errors:{...state.errors},userId,busy,form:{...form},catalog:catalog?copy(catalog):null,receipt:receipt?{...receipt}:null,hasPendingRequest:pendingId!==null,isDirty:dirty(),canStartAnother:state.phase==='confirmed'&&state.recoveryCleared&&!busy}:{phase:'closed',busy:false,form:null,catalog:null,receipt:null,errors:{},error:null,isDirty:false,hasPendingRequest:false,canStartAnother:false};
 const emit=()=>{if(current())for(const listener of listeners)try{listener(snapshot());}catch{}};
 const dispose=()=>{if(!active)return;active=false;form=emptySupportForm();catalog=null;receipt=null;pendingId=null;for(const listener of listeners)try{listener(snapshot());}catch{}listeners.clear();onDispose();};
 const run=async task=>{if(!current()||busy)return false;busy=true;emit();try{return await task();}finally{busy=false;emit();}};
 const owned=(value,id)=>value&&value.id===expectedId(id)&&value.userId===userId&&WEB_SUPPORT_FIELDS.topics.some(t=>t.value===value.issueType)&&typeof value.createdAt==='string'&&Number.isFinite(Date.parse(value.createdAt));
 const confirmed=async(value,recovered)=>{
  if(!owned(value,pendingId))throw Error('Unconfirmed support receipt.');receipt={id:value.id,userId,issueType:value.issueType,createdAt:value.createdAt};form=emptySupportForm();state={phase:'confirmed',errors:{},error:null,recovered,recoveryCleared:false};emit();
  try{const reference=await services.readReference();if(!current())return false;if(reference!==null&&reference!==pendingId)throw Error('Another pending request.');if(reference!==null)await services.release(pendingId);if(!current())return false;pendingId=null;state={...state,recoveryCleared:true};}
  catch{if(current())state={...state,error:'Your support request is saved, but this device could not clear its recovery reference. Check the saved request before starting another.'};}return true;
 };
 const recover=async()=>{
  const existing=await services.readReference();if(!current())return false;
  if(existing&&pendingId&&existing!==pendingId)throw Error('Request identity changed.');pendingId=existing||pendingId;
  if(!pendingId){state={phase:'editing',errors:{},error:null,recovered:false,recoveryCleared:false};return true;}
  const value=await services.receipt(pendingId);if(!current())return false;if(value)return confirmed(value,true);
  state={phase:'editing',errors:{},error:'No saved request was found. Review your entries; submitting will use the same saved reference.',recovered:false,recoveryCleared:false};return true;
 };
 return Object.freeze({userId,isCurrent:current,getSnapshot:snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  load(){return run(async()=>{state={...state,phase:'loading',errors:{},error:null};emit();try{const loaded=await services.catalog();if(!current())return false;if(!loaded||loaded.issueTypes.length!==WEB_SUPPORT_FIELDS.topics.length||!WEB_SUPPORT_FIELDS.topics.every(t=>loaded.issueTypes.some(r=>r.id===t.value&&r.label===t.label)))throw Error('Catalog changed.');catalog=copy(loaded);return await recover();}catch(e){if(e?.code==='account_changed'){dispose();return false;}if(current())state={...state,phase:pendingId?'uncertain':'error',error:e?.code==='feedback_server_version'?'Support requests are not available in this app version yet. Your existing requests are unchanged.':'Support could not be loaded. Try again; nothing new was submitted.'};return false;}});},
  change(name,value){if(!current()||busy||state.phase!=='editing'||!Object.hasOwn(form,name))return false;if(name==='anonymized'?typeof value!=='boolean':typeof value!=='string'||value.length>16000)return false;form={...form,[name]:value};state={...state,errors:{},error:null};emit();return true;},
  submit(){if(!current()||busy||state.phase!=='editing')return Promise.resolve(false);const errors=supportFormErrors(form);if(Object.keys(errors).length){state={...state,errors,error:'Review the highlighted entries.'};emit();return Promise.resolve(false);}const payload=supportFormPayload({...form});return run(async()=>{
   state={...state,phase:'sending',errors:{},error:null};emit();try{pendingId=pendingId||createRequestId();expectedId(pendingId);const result=await services.submit(pendingId,payload);if(!current())return false;return await confirmed(result,false);}
   catch(e){if(e?.code==='account_changed'){dispose();return false;}if(current()){const editable=['feedback_validation','feedback_profile_required','feedback_server_version'].includes(e?.code);state={...state,phase:editable?'editing':'uncertain',error:e?.code==='feedback_profile_required'?'An active agent or brokerage administrator profile is required for AI calibration feedback.':e?.code==='feedback_server_version'?'Support requests are not available in this app version yet. Your existing requests are unchanged.':editable?'Review the support topic and message before submitting.':'Your support request could not be confirmed. Check the existing request before trying again.'};}return false;}
  });},
  check(){if(!catalog)return Promise.resolve(false);return run(async()=>{try{return await recover();}catch(e){if(e?.code==='account_changed'){dispose();return false;}if(current())state={...state,phase:receipt?'confirmed':'uncertain',error:'Your saved request could not be checked. Keep this reference and check again before submitting.'};return false;}});},
  startAnother(){if(!current()||busy||state.phase!=='confirmed'||!state.recoveryCleared)return false;receipt=null;pendingId=null;form=emptySupportForm();state={phase:'editing',errors:{},error:null,recovered:false,recoveryCleared:false};emit();return true;},
  dispose
 });
}
