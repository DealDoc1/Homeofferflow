import {loadNativePurchaseEligibility} from './native-purchase-eligibility.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {claimAppleVerification} from './apple-verification-gate.mjs';
import {projectApplePurchaseRecovery} from './apple-purchase-recovery.mjs';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const failure=(code='apple_queue_unconfirmed')=>Object.assign(Error({
 apple_queue_server_version:'Queued receipt verification is not available in this app version yet.',
 apple_queue_limited:'Purchase verification is already running or temporarily limited. Wait before checking again.',
 apple_queue_unmatched:'This receipt could not be matched to your saved subscription.'
}[code]||'The queued App Store receipt could not be confirmed. Leave it unfinished and check again later.'),{code});
export function projectAppleQueueConfirmation(value,userId,intentId){
 if(value?.nativeAppleQueueConfirmationVersion!==1)throw failure('apple_queue_server_version');
 if(value.finishAllowed!==true||typeof value.receiptTransactionId!=='string'||!/^[1-9][0-9]{0,39}$/.test(value.receiptTransactionId))throw failure();
 try{
  const owned=projectApplePurchaseRecovery({...value,nativeAppleRecoveryVersion:1},userId,intentId);
  const checked=Date.parse(owned.verifiedAt);if(checked<Date.now()-120000||checked>Date.now()+5000)throw failure();
  return {...owned,nativeAppleQueueConfirmationVersion:1,receiptTransactionId:value.receiptTransactionId,finishAllowed:true};
 }catch{throw failure();}
}
// A single bounded verification request. No SDK finish, restore, purchase,
// browser, entitlement authority, receipt persistence or automatic replay.
export async function confirmAppleQueueReceipt(client,userId,{intentId,signedTransaction,fetchImpl=fetch,
 isCurrent=()=>true,timeoutMs=190000}={}){
 if(!uuid(userId)||(intentId!==undefined&&!uuid(intentId))
  ||typeof signedTransaction!=='string'||signedTransaction.length>32768||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(signedTransaction)
  ||!client?.auth?.getSession||typeof fetchImpl!=='function'||typeof isCurrent!=='function'
  ||!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>190000)throw failure();
 const release=claimAppleVerification(client,userId,()=>failure('apple_queue_limited'));
 const controller=new AbortController(),deadline=Date.now()+timeoutMs;let timer;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadline)throw failure();};
 const auth=async()=>{
  check();const value=await client.auth.getSession();check();
  if(value?.error||!value?.data?.session?.access_token)throw sessionExpiredError();
  if(value.data.session.user?.id!==userId)throw accountChangedError();
  return value.data.session.access_token;
 };
 const work=(async()=>{
  check();
  const options=await loadNativePurchaseEligibility(client,userId,'apple',{fetchImpl,isCurrent:()=>isCurrent()&&!controller.signal.aborted,
   timeoutMs:Math.max(1,Math.min(30000,deadline-Date.now()))});check();
  if(options.appleQueueRecoveryAvailable!==true||options.appleQueueContextVersion!==2||options.appleQueueConfirmationVersion!==1)throw failure('apple_queue_server_version');
  const token=await auth();
  const response=await fetchImpl(HOME_OFFER_FLOW_ORIGIN+'/api/create-billing-portal?scope=native_apple_queue_confirmation',{
   method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,
   headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token},
   body:JSON.stringify({nativeAppleQueueConfirmationVersion:1,...(intentId===undefined?{}:{intentId}),signedTransaction})});
  check();await auth();
  if(response.status===401)throw sessionExpiredError();
  if(response.status===429)throw failure('apple_queue_limited');
  if(response.status===409)throw failure('apple_queue_unmatched');
  if(response.status!==200||!response.ok)throw failure();
  const length=response.headers?.get?.('content-length');
  if(length!==undefined&&length!==null&&(!/^\d+$/.test(length)||Number(length)>4096))throw failure();
  const raw=await response.text();check();if(raw.length>4096)throw failure();
  const value=JSON.parse(raw);await auth();check();
  return projectAppleQueueConfirmation(value,userId,intentId);
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure());},timeoutMs);})]);}
 catch(error){
  if(['account_changed','session_expired','apple_queue_server_version','apple_queue_limited','apple_queue_unmatched'].includes(error?.code))throw error;
  throw failure();
 }finally{clearTimeout(timer);controller.abort();release();}
}
