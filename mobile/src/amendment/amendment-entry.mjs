import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
const valid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)&&!/^0{8}-0{4}-0{4}-0{12}$/.test(value);
const unavailable=()=>Object.assign(Error('Contract amendments are not available in this app version yet. Your saved documents are unchanged.'),{code:'amendment_server_version',customerSafe:true});
function validate({userId,isCurrent,initialAgreementId=null,runtime,loadAvailability}){
 if(!valid(userId)||typeof isCurrent!=='function'||initialAgreementId!==null&&!valid(initialAgreementId)||!runtime?.createSession||typeof loadAvailability!=='function')throw TypeError('Choose the current account and saved amendment.');
 return()=>{if(!isCurrent())throw accountChangedError();};
}
// Disabled new delivery must not hide a device-held request that needs a safe
// status check. Its existing owned ID is the only fallback entry allowed.
export async function loadAmendmentEntryAvailability(options){
 const check=validate(options);check();const value=await options.loadAvailability({userId:options.userId,isCurrent:options.isCurrent});check();if(value?.available===true)return{available:true,pendingOnly:false};
 const flow=options.runtime.createSession({userId:options.userId,isCurrent:options.isCurrent});
 try{const result=await flow.recoverPendingDelivery();check();return{available:result?.kind==='saved_delivery',pendingOnly:result?.kind==='saved_delivery'};}finally{flow.dispose();}
}
export async function createAmendmentEntry(options){
 const check=validate(options);check();let flow;
 try{
  const availability=await options.loadAvailability({userId:options.userId,isCurrent:options.isCurrent});check();
  flow=options.runtime.createSession({userId:options.userId,isCurrent:options.isCurrent});check();
  if(availability?.available!==true){
   const pending=await flow.recoverPendingDelivery();check();
   if(pending?.kind!=='saved_delivery'||options.initialAgreementId!=null&&pending.agreement.id!==options.initialAgreementId)throw unavailable();
   return{flow,initialAgreementId:pending.agreement.id,pendingOnly:true};
  }
  return{flow,initialAgreementId:options.initialAgreementId??null,pendingOnly:false};
 }catch(error){flow?.dispose();throw error;}
}
