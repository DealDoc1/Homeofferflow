import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError,fetchWithSessionRecovery} from '../auth/session-recovery-fetch.mjs';
const states=new Set(['unavailable','no_subscription','eligible','scheduled','ended','not_eligible']);
const statuses=new Set(['active','trialing','past_due','unpaid','canceled','incomplete','incomplete_expired','paused']);
const reasons=new Set([null,'disabled','no_subscription','ended','already_scheduled','inactive_subscription','managed_subscription','period_needs_review']);
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const failure=(code='billing_cancellation_unconfirmed')=>Object.assign(Error(code==='billing_cancellation_server_version'?'Renewal management is not available in this app version yet.':'The renewal request could not be confirmed. Check the latest status before making another request.'),{code});
const stamp=value=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().replace('.000Z','Z')!==value)throw failure();
 return value;
};
// Read only the bounded ASCII envelope to correlate replies. The server alone
// verifies its signature and authorizes the operation; no client decoding grants authority.
export function cancellationReviewProof(receipt){
 try{
  if(typeof receipt!=='string'||receipt.length>2048||! /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(receipt))throw failure();
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';let bits=0,buffer=0,decoded='';
  for(const char of receipt.split('.')[0]){buffer=(buffer<<6)|alphabet.indexOf(char);bits+=6;if(bits>=8){bits-=8;const code=(buffer>>bits)&255;if(code<32||code>126)throw failure();decoded+=String.fromCharCode(code);buffer&=(1<<bits)-1;}}
  const value=JSON.parse(decoded);
  if(value?.version!==2||! /^[a-f0-9]{32}$/.test(value.nonce)||!hash(value.identityHash)||!hash(value.detailsHash)||!hash(value.termsHash)||!hash(value.ownerHash)||!Number.isSafeInteger(value.issuedAt)||!Number.isSafeInteger(value.expiresAt)||!Number.isSafeInteger(value.periodEnd)||value.expiresAt>value.periodEnd||value.expiresAt<=value.issuedAt||value.expiresAt-value.issuedAt>600)throw failure();
  return {requestId:value.nonce,contextHash:value.identityHash,periodEnd:value.periodEnd,expiresAt:value.expiresAt,issuedAt:value.issuedAt};
 }catch{throw failure();}
}
function currentState(value){
 if(!value||!states.has(value.state)||!reasons.has(value.reason)||value.subscriptionStatus!==null&&!statuses.has(value.subscriptionStatus)||value.contextHash!==null&&!hash(value.contextHash))throw failure();
 const result={state:value.state,subscriptionStatus:value.subscriptionStatus,reason:value.reason,contextHash:value.contextHash};
 for(const key of ['periodEnd','trialEnd','cancellationDate'])result[key]=value[key]===null?null:stamp(value[key]);
 if(['eligible','scheduled','ended','not_eligible'].includes(result.state)&&(!hash(result.contextHash)||!statuses.has(result.subscriptionStatus)))throw failure();
 if(result.state==='eligible'&&(!result.periodEnd||result.cancellationDate!==result.periodEnd||!['active','trialing','past_due'].includes(result.subscriptionStatus)))throw failure();
 if(result.state==='scheduled'&&!result.cancellationDate||result.state==='ended'&&!['canceled','incomplete_expired'].includes(result.subscriptionStatus))throw failure();
 return result;
}
export function projectCancellationPreview(value,userId){
 if(value?.nativeBillingCancellationVersion!==1)throw failure('billing_cancellation_server_version');
 if(value.userId!==userId||typeof value.available!=='boolean'||typeof value.mutationSupported!=='boolean'||typeof value.eligibleForCancellation!=='boolean'||value.nativeBillingCancellationWriteVersion!==(value.mutationSupported?1:null))throw failure();
 const result={...currentState(value),available:value.available,mutationSupported:value.mutationSupported,reviewReceipt:null,reviewExpiresAt:null};
 if(value.eligibleForCancellation!==(value.state==='eligible')||value.available===(value.state==='unavailable'))throw failure();
 if(value.state==='eligible'){
  const proof=cancellationReviewProof(value.reviewReceipt);stamp(value.reviewExpiresAt);
  if(proof.contextHash!==result.contextHash||proof.periodEnd!==Date.parse(result.periodEnd)/1000||proof.expiresAt!==Date.parse(value.reviewExpiresAt)/1000)throw failure();
  result.reviewReceipt=value.reviewReceipt;result.reviewExpiresAt=value.reviewExpiresAt;
 }else if(value.reviewReceipt!==null||value.reviewExpiresAt!==null)throw failure();
 return result;
}
export function projectCancellationResult(value,userId,review,status){
 const proof=cancellationReviewProof(review.reviewReceipt);
 if(value?.nativeBillingCancellationWriteVersion!==1||value.userId!==userId||value.requestId!==proof.requestId||!['scheduled','already_scheduled','already_ended','unconfirmed'].includes(value.outcome)||status!==(value.outcome==='unconfirmed'?202:200))throw failure();
 const current=value.current===null?null:currentState(value.current);
 if(current&&current.contextHash!==proof.contextHash)throw failure();
 if(value.outcome!=='unconfirmed'&&(!current||value.outcome==='already_ended'&&current.state!=='ended'||value.outcome!=='already_ended'&&(current.state!=='scheduled'||current.periodEnd!==review.periodEnd||current.cancellationDate!==review.periodEnd)))throw failure();
 return {outcome:value.outcome,current};
}
async function requestCancellation(client,userId,review,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=45000}={}){
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId||'')||!client?.auth?.getSession||typeof isCurrent!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw failure();
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw failure();};
 const auth=async()=>{check();const result=await client.auth.getSession();check();const session=result?.data?.session;if(result?.error||!session?.access_token)throw sessionExpiredError();if(session.user?.id!==userId)throw accountChangedError();return session.access_token;};
 const work=(async()=>{
  const accessToken=await auth();
  const request={...(review?{method: 'PUT'}:{method: 'GET'}),credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json'}};
  if(review){
   const proof=cancellationReviewProof(review.reviewReceipt);
   if(!review.available||!review.mutationSupported||review.state!=='eligible'||proof.contextHash!==review.contextHash||proof.periodEnd!==Date.parse(review.periodEnd)/1000||proof.expiresAt!==Date.parse(review.reviewExpiresAt)/1000||Date.now()/1000<proof.issuedAt||Date.now()/1000>=proof.expiresAt)throw failure();
   request.headers['Content-Type']='application/json';request.body=JSON.stringify({nativeBillingCancellationWriteVersion:1,action:'cancel_at_period_end',confirmed:true,reviewReceipt:review.reviewReceipt});
  }
  const url=HOME_OFFER_FLOW_ORIGIN+'/api/create-billing-portal'+(review?'':'?scope=native_billing_cancellation&nativeBillingCancellationVersion=1');
  // Never automatically replay a financial request, including on 401. A fresh
  // sign-in/status check and explicit review are needed after uncertain delivery.
  const response=review?await fetchImpl(url,{...request,headers:{...request.headers,Authorization:'Bearer '+accessToken},signal:controller.signal}):await fetchWithSessionRecovery({fetchImpl,url,request,accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt});
  check();await auth();if(response.status===401)throw sessionExpiredError();if(![200,202].includes(response.status)||Number(response.headers?.get?.('content-length')||0)>10000)throw failure();
  const value=await response.json();check();await auth();return review?projectCancellationResult(value,userId,review,response.status):projectCancellationPreview(value,userId);
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure());},timeoutMs);})]);}
 catch(error){if(['account_changed','session_expired','session_refresh_timeout','billing_cancellation_server_version'].includes(error?.code))throw error;throw failure();}
 finally{clearTimeout(timer);controller.abort();}
}
export const loadBillingCancellation=(client,userId,options)=>requestCancellation(client,userId,null,options);
export const confirmBillingCancellation=(client,userId,review,options)=>{
 if(!review)throw failure();
 const snapshot=Object.fromEntries(['state','available','mutationSupported','periodEnd','reviewExpiresAt','contextHash','reviewReceipt'].map(key=>[key,review[key]]));
 return requestCancellation(client,userId,snapshot,options);
};
