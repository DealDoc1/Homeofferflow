import {projectNativePurchaseEligibility} from './native-purchase-eligibility.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {claimAppleVerification} from './apple-verification-gate.mjs';
import {parseCalendarDate} from '../data/calendar-date.mjs';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const failure=(code='apple_pending_unconfirmed')=>Object.assign(Error(code==='apple_pending_busy'
 ?'Another purchase check is running. Wait for it to finish.'
 :code==='apple_pending_server_version'?'Existing purchase recovery is not available in this app version yet.'
 :'The existing purchase could not be checked. No new purchase was started.'),{code});
function stamp(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  ||!parseCalendarDate(value.slice(0,10))||+value.slice(11,13)>23||+value.slice(14,16)>59||+value.slice(17,19)>59
  ||value.at(-1)!=='Z'&&(+value.slice(-5,-3)>23||+value.slice(-2)>59))return NaN;
 return Date.parse(value);
}
// Private in-memory recovery hints only. Never use as launch/entitlement proof.
export function projectApplePendingPurchase(value,userId){
 if(value?.nativeApplePendingVersion!==1)throw failure('apple_pending_server_version');
 if(!uuid(userId)||value.userId!==userId||value.purchaseStarted!==false||!['none','unavailable','pending'].includes(value.state))throw failure();
 const result={nativeApplePendingVersion:1,userId,state:value.state,purchaseStarted:false};
 if(value.state!=='pending'){
  if(['intentId','requestHash','appAccountToken','environment','productId','billing','createdAt','expiresAt','startedAt'].some(key=>value[key]!==undefined))throw failure();
  return Object.freeze(result);
 }
 const created=stamp(value.createdAt),expires=stamp(value.expiresAt),started=stamp(value.startedAt),now=Date.now();
 if(!uuid(value.intentId)||!uuid(value.appAccountToken)||typeof value.requestHash!=='string'||!/^[a-f0-9]{64}$/.test(value.requestHash)
  ||!['Production','Sandbox'].includes(value.environment)||!['monthly','annual'].includes(value.billing)
  ||typeof value.productId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/.test(value.productId)
  ||!Number.isFinite(created)||!Number.isFinite(expires)||!Number.isFinite(started)
  ||expires-created!==86400000||started<created||created>now+5000||started>now+5000)throw failure();
 // Expiry does not cancel a started store effect. Keep the same context for
 // server verification even after its original checkout window has elapsed.
 return Object.freeze({...result,intentId:value.intentId,requestHash:value.requestHash,appAccountToken:value.appAccountToken,
  environment:value.environment,billing:value.billing,productId:value.productId,
  createdAt:value.createdAt,expiresAt:value.expiresAt,startedAt:value.startedAt});
}
// Version2 adds an already-owned completed attempt. These private matching
// hints are never proof of entitlement or permission to launch/finish a purchase.
export function projectAppleQueueContext(value,userId){
 if(value?.nativeApplePendingVersion!==2)throw failure('apple_pending_server_version');
 const owned=value.state==='owned';
 if(!owned&&(!['none','unavailable','pending'].includes(value.state)||value.originalTransactionId!==undefined||value.products!==undefined))throw failure();
 const base=projectApplePendingPurchase({...value,nativeApplePendingVersion:1,state:owned?'pending':value.state},userId);
 if(!owned)return Object.freeze({...base,nativeApplePendingVersion:2});
 if(typeof value.originalTransactionId!=='string'||!/^[1-9][0-9]{0,39}$/.test(value.originalTransactionId))throw failure();
 const products=projectNativePurchaseEligibility({nativePurchaseEligibilityVersion:1,userId,store:'apple',decision:'eligible',
  productsConfigured:true,products:value.products,purchaseAvailable:false,restoreAvailable:false},userId,'apple').products;
 if(!products.some(plan=>plan.productId===base.productId&&plan.billing===base.billing))throw failure();
 return Object.freeze({...base,nativeApplePendingVersion:2,state:'owned',originalTransactionId:value.originalTransactionId,
  products:Object.freeze(products.map(plan=>Object.freeze(plan)))});
}
export async function loadApplePendingPurchase(client,userId,{version=1,fetchImpl=fetch,isCurrent=()=>true,timeoutMs=version===2?90000:50000}={}){
 if(![1,2].includes(version)||!uuid(userId)||!client?.auth?.getSession||typeof fetchImpl!=='function'||typeof isCurrent!=='function'
  ||!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>(version===2?90000:50000))throw failure();
 const release=claimAppleVerification(client,userId,()=>failure('apple_pending_busy'));
 const controller=new AbortController(),deadline=Date.now()+timeoutMs;let timer;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadline)throw failure();};
 const auth=async()=>{check();const result=await client.auth.getSession();check();
  if(result?.error||!result?.data?.session?.access_token)throw sessionExpiredError();
  if(result.data.session.user?.id!==userId)throw accountChangedError();return result.data.session.access_token;};
 const work=(async()=>{
  const token=await auth();
  const response=await fetchImpl(HOME_OFFER_FLOW_ORIGIN+'/api/create-billing-portal?scope=native_apple_pending&nativeApplePendingVersion='+version,{
   method:'GET',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,
   headers:{Accept:'application/json',Authorization:'Bearer '+token}});
  check();await auth();if(response.status===401)throw sessionExpiredError();
  if(response.status!==200||!response.ok)throw failure();
  const size=response.headers?.get?.('content-length');
  if(size!=null&&(!/^\d+$/.test(size)||Number(size)>4096))throw failure();
  const raw=await response.text();check();if(raw.length>4096)throw failure();
  const value=JSON.parse(raw);await auth();check();return (version===2?projectAppleQueueContext:projectApplePendingPurchase)(value,userId);
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure());},timeoutMs);})]);}
 catch(error){if(['account_changed','session_expired','apple_pending_server_version'].includes(error?.code))throw error;throw failure();}
 finally{clearTimeout(timer);controller.abort();release();}
}
