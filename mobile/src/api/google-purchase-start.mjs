import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {claimGoogleVerification} from './google-verification-gate.mjs';

const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const failure=(code='google_start_unconfirmed')=>Object.assign(Error({
 google_start_busy:'Another purchase check is running. Wait for it to finish.',
 google_start_recovery:'Check your current subscription or recover the existing purchase before trying again.',
 google_start_server_version:'Purchases are not available in this app version yet.'
}[code]||'The purchase attempt could not be confirmed. Check your subscription before trying again.'),{code});
function selection(value){
 if(!['monthly','annual'].includes(value?.billing)||typeof value.productId!=='string'||!/^[a-z0-9][a-z0-9_.]{0,39}$/.test(value.productId)
  ||typeof value.basePlanId!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value.basePlanId))throw failure();
 return {billing:value.billing,productId:value.productId,basePlanId:value.basePlanId};
}
const stamp=value=>typeof value==='string'&&value.length<=40&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)?Date.parse(value):NaN;

// A verified response describes one attempt, not paid access. The account token
// is an opaque store association, held only in memory for a future SDK launch.
export function projectGooglePurchaseStart(value,userId,chosen){
 const plan=selection(chosen);
 if(value?.nativeGoogleStartVersion!==1)throw failure('google_start_server_version');
 const created=stamp(value.createdAt),expires=stamp(value.expiresAt),now=Date.now();
 if(!uuid(userId)||value.userId!==userId||!uuid(value.intentId)
  ||typeof value.requestHash!=='string'||!/^[a-f0-9]{64}$/.test(value.requestHash)
  ||!['Production','Sandbox'].includes(value.environment)||value.purchaseStarted!==false
  ||!['ready','recovery_required'].includes(value.launchState)
  ||value.billing!==plan.billing||value.productId!==plan.productId||value.basePlanId!==plan.basePlanId
  ||!Number.isFinite(created)||!Number.isFinite(expires)||expires-created!==86400000||created>now+5000
  ||value.launchState==='ready'&&(!uuid(value.appAccountToken)||expires-now<=300000)
  ||value.launchState==='recovery_required'&&value.appAccountToken!==undefined)throw failure();
 return Object.freeze({nativeGoogleStartVersion:1,userId,intentId:value.intentId,requestHash:value.requestHash,
  environment:value.environment,...plan,createdAt:value.createdAt,expiresAt:value.expiresAt,
  launchState:value.launchState,purchaseStarted:false,
  ...(value.launchState==='ready'?{appAccountToken:value.appAccountToken}:{})});
}

// Deliberate single POST: no retries, SDK call, browser, acknowledgement, receipt
// persistence or local access grant. Lost responses must not launch a purchase.
export async function startGooglePurchase(client,userId,{plan,confirmed=false,fetchImpl=fetch,isCurrent=()=>true,timeoutMs=60000}={}){
 const chosen=selection(plan);
 if(!uuid(userId)||confirmed!==true||!client?.auth?.getSession||typeof fetchImpl!=='function'||typeof isCurrent!=='function'
  ||!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>60000)throw failure();
 const release=claimGoogleVerification(client,userId,()=>failure('google_start_busy'));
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
  const response=await fetchImpl(HOME_OFFER_FLOW_ORIGIN+'/api/create-billing-portal?scope=native_google_purchase_start',{
   method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,
   headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token},
   body:JSON.stringify({nativeGoogleStartVersion:1,...chosen,confirmed:true})});
  check();await auth();
  if(response.status===401)throw sessionExpiredError();
  if(response.status===409)throw failure('google_start_recovery');
  if(response.status!==200||!response.ok)throw failure();
  const length=response.headers?.get?.('content-length');
  if(length!==undefined&&length!==null&&(!/^\d+$/.test(length)||Number(length)>4096))throw failure();
  const raw=await response.text();check();if(raw.length>4096)throw failure();
  const value=JSON.parse(raw);await auth();check();
  return projectGooglePurchaseStart(value,userId,chosen);
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure());},timeoutMs);})]);}
 catch(error){
  if(['account_changed','session_expired','google_start_recovery','google_start_server_version'].includes(error?.code))throw error;
  throw failure();
 }finally{clearTimeout(timer);controller.abort();release();}
}
