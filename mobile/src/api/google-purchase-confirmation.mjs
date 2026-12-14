import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {projectGooglePurchaseRecovery} from './google-purchase-recovery.mjs';
import {claimGoogleVerification} from './google-verification-gate.mjs';

const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const failure=(code='google_confirmation_unconfirmed')=>Object.assign(new Error({
 google_confirmation_server_version:'Purchase confirmation is not available in this app version yet.',
 google_confirmation_limited:'Purchase verification is already running or temporarily limited. Wait before checking again.',
 google_confirmation_unmatched:'This purchase could not be matched. Recover the existing purchase before trying again.'
}[code]||'Google Play purchase confirmation could not be completed. Recover the existing purchase before trying again.'),{code});

export function projectGooglePurchaseConfirmation(value,userId,intentId){
 if(value?.nativeGoogleConfirmationVersion!==1)throw failure('google_confirmation_server_version');
 if(!['completed','pending','recovery_required'].includes(value.confirmationState)
  ||value.confirmationState==='completed'&&value.state!=='active'
  ||value.confirmationState==='pending'&&!['active','pending'].includes(value.state)
  ||value.confirmationState==='recovery_required'&&['active','pending'].includes(value.state))throw failure();
 try{
  const result=projectGooglePurchaseRecovery({...value,nativeGoogleRecoveryVersion:1},userId,intentId);
  return {...result,confirmationState:value.confirmationState};
 }catch{throw failure();}
}

// This submits a receipt from an already-started attempt. It never launches the
// store, acknowledges locally, opens a browser, retries or persists a clear token.
export async function confirmGooglePurchase(client,userId,{intentId,requestHash,purchaseToken,fetchImpl=fetch,
 isCurrent=()=>true,timeoutMs=190000}={}){
 if(!uuid(userId)||!uuid(intentId)||typeof requestHash!=='string'||!/^[a-f0-9]{64}$/.test(requestHash)
  ||typeof purchaseToken!=='string'||!/^[A-Za-z0-9._~+=/-]{16,4096}$/.test(purchaseToken)
  ||!client?.auth?.getSession||typeof fetchImpl!=='function'||typeof isCurrent!=='function'
  ||!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>190000)throw failure();
 const release=claimGoogleVerification(client,userId,()=>failure('google_confirmation_limited'));
 const controller=new AbortController(),deadline=Date.now()+timeoutMs;let timer;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadline)throw failure();};
 const auth=async()=>{
  check();const value=await client.auth.getSession();check();
  if(value?.error||!value?.data?.session?.access_token)throw sessionExpiredError();
  if(value.data.session.user?.id!==userId)throw accountChangedError();
  return value.data.session.access_token;
 };
 const work=(async()=>{
  const token=await auth();
  const response=await fetchImpl(HOME_OFFER_FLOW_ORIGIN+'/api/create-billing-portal?scope=native_google_confirmation',{
   method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,
   headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token},
   body:JSON.stringify({nativeGoogleConfirmationVersion:1,intentId,requestHash,purchaseToken})});
  check();await auth();
  if(response.status===401)throw sessionExpiredError();
  if(response.status===429)throw failure('google_confirmation_limited');
  if(response.status===409)throw failure('google_confirmation_unmatched');
  if(response.status!==200||!response.ok)throw failure();
  const length=response.headers?.get?.('content-length');
  if(length!==undefined&&length!==null&&(!/^\d+$/.test(length)||Number(length)>4096))throw failure();
  const raw=await response.text();check();if(raw.length>4096)throw failure();
  const value=JSON.parse(raw);await auth();check();
  return projectGooglePurchaseConfirmation(value,userId,intentId);
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure());},timeoutMs);})]);}
 catch(error){
  if(['account_changed','session_expired','google_confirmation_server_version','google_confirmation_limited','google_confirmation_unmatched'].includes(error?.code))throw error;
  throw failure();
 }finally{clearTimeout(timer);controller.abort();release();}
}
