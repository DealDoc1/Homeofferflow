import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError,fetchWithSessionRecovery} from '../auth/session-recovery-fetch.mjs';
const unavailable=()=>Object.assign(Error('Packet usage could not be checked. Try again.'),{code:'packet_usage_unavailable'});
export function projectPacketUsage(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.billingMonth!=='string'||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(value.billingMonth)||value.billingMonth.startsWith('0000')||['used','reserved','limit'].some(key=>!Number.isSafeInteger(value[key])||value[key]<0)||value.limit>10000)throw unavailable();
 return {billingMonth:value.billingMonth,used:value.used,reserved:value.reserved,limit:value.limit,remaining:Math.max(0,value.limit-value.used-value.reserved)};
}
export async function loadPacketUsage(client,userId,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=15000}={}){
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId||'')||!client?.auth?.getSession||typeof isCurrent!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw unavailable();
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw unavailable();};
 const auth=async()=>{check();const value=await client.auth.getSession();check();if(value?.error||!value?.data?.session?.access_token)throw sessionExpiredError();if(value.data.session.user?.id!==userId)throw accountChangedError();return value.data.session.access_token;};
 const work=(async()=>{
  const accessToken=await auth();
  // Legacy API requires a syntactically valid month. The database selects the
  // actual current UTC month; never use this hint as billing authority.
  const billingMonth=new Date().toISOString().slice(0,7);
  const response=await fetchWithSessionRecovery({fetchImpl,url:HOME_OFFER_FLOW_ORIGIN+'/api/submit-feedback',accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt,
   request:{method: 'POST',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({action:'usage_summary',billingMonth})}});
  check();await auth();if(response.status===401)throw sessionExpiredError();if(!response.ok||Number(response.headers?.get?.('content-length')||0)>4096)throw unavailable();
  const value=await response.json();check();await auth();return projectPacketUsage(value);
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(unavailable());},timeoutMs);})]);}
 catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw unavailable();}
 finally{clearTimeout(timer);controller.abort();}
}
