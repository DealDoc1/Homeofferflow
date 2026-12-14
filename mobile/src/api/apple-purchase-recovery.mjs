import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {parseCalendarDate} from '../data/calendar-date.mjs';
import {claimAppleVerification} from './apple-verification-gate.mjs';

const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const failure=(code='apple_recovery_unconfirmed')=>Object.assign(new Error({
 apple_recovery_server_version:'Purchase recovery is not available in this app version yet.',
 apple_recovery_limited:'Purchase verification is already running or temporarily limited. Wait before checking again.',
 apple_recovery_unmatched:'Your saved purchase could not be matched. No new purchase was started.'
}[code]||'Apple purchase recovery could not be confirmed. No new purchase was started.'),{code});
const stamp=value=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  ||!parseCalendarDate(value.slice(0,10))||+value.slice(11,13)>23||+value.slice(14,16)>59||+value.slice(17,19)>59
  ||(value.at(-1)!=='Z'&&(+value.slice(-5,-3)>23||+value.slice(-2)>59))||!Number.isFinite(Date.parse(value)))throw failure();
 return value;
};
function subscription(value){
 if(value===null)return null;
 if(!value||Array.isArray(value)||typeof value.role!=='string'||! /^[a-z0-9_]{1,80}$/.test(value.role)
  ||typeof value.plan!=='string'||! /^[a-z0-9_]{1,80}$/.test(value.plan)
  ||!['active','trialing','free_admin','past_due','incomplete','unpaid','paused','beta','canceled','incomplete_expired'].includes(value.status)
  ||!Number.isSafeInteger(value.packet_limit)||value.packet_limit< -1||typeof value.cancel_at_period_end!=='boolean')throw failure();
 const result={role:value.role,plan:value.plan,status:value.status,packet_limit:value.packet_limit,cancel_at_period_end:value.cancel_at_period_end};
 for(const key of ['trial_ends_at','current_period_end','cancel_at'])result[key]=value[key]===null?null:stamp(value[key]);
 return result;
}

// The effective server subscription is the only display snapshot. An active
// Sandbox receipt is never treated as paid access by this adapter.
export function projectApplePurchaseRecovery(value,userId,intentId){
 if(value?.nativeAppleRecoveryVersion!==1)throw failure('apple_recovery_server_version');
 if(!uuid(userId)||value.userId!==userId||!uuid(value.intentId)||(intentId!==undefined&&value.intentId!==intentId)
  ||!['Production','Sandbox'].includes(value.environment)||!['active','expired','billing_retry','grace_period','revoked','superseded'].includes(value.state)
  ||value.purchaseStarted!==false)throw failure();
 return {intentId:value.intentId,environment:value.environment,state:value.state,verifiedAt:stamp(value.verifiedAt),
  subscription:subscription(value.subscription),purchaseStarted:false};
}

export async function recoverApplePurchase(client,userId,{intentId,fetchImpl=fetch,isCurrent=()=>true,timeoutMs=190000}={}){
 if(!uuid(userId)||(intentId!==undefined&&!uuid(intentId))||!client?.auth?.getSession||typeof fetchImpl!=='function'
  ||typeof isCurrent!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>190000)throw failure();
 const release=claimAppleVerification(client,userId,()=>failure('apple_recovery_limited'));
 const controller=new AbortController(),deadline=Date.now()+timeoutMs;let timer;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadline)throw failure();};
 const auth=async()=>{
  check();const result=await client.auth.getSession();check();
  if(result?.error||!result?.data?.session?.access_token)throw sessionExpiredError();
  if(result.data.session.user?.id!==userId)throw accountChangedError();
  return result.data.session.access_token;
 };
 const work=(async()=>{
  const token=await auth();
  const body={nativeAppleRecoveryVersion:1};if(intentId!==undefined)body.intentId=intentId;
  // No automatic replay, even on 401: verification consumes a bounded server
  // slot and a lost reply may already have completed. This never starts billing.
  const response=await fetchImpl(HOME_OFFER_FLOW_ORIGIN+'/api/create-billing-portal?scope=native_apple_recovery',{
   method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,
   headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
  check();await auth();
  if(response.status===401)throw sessionExpiredError();
  if(response.status===429)throw failure('apple_recovery_limited');
  if(response.status===409)throw failure('apple_recovery_unmatched');
  if(response.status!==200||!response.ok)throw failure();
  const length=response.headers?.get?.('content-length');
  if(length!==undefined&&length!==null&&(!/^\d+$/.test(length)||Number(length)>4096))throw failure();
  const raw=await response.text();check();if(raw.length>4096)throw failure();
  const value=JSON.parse(raw);await auth();check();
  return projectApplePurchaseRecovery(value,userId,intentId);
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure());},timeoutMs);})]);}
 catch(error){
  if(['account_changed','session_expired','apple_recovery_server_version','apple_recovery_limited','apple_recovery_unmatched'].includes(error?.code))throw error;
  throw failure();
 }finally{clearTimeout(timer);controller.abort();release();}
}
