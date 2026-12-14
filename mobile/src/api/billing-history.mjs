import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError,fetchWithSessionRecovery} from '../auth/session-recovery-fetch.mjs';
const id=value=>typeof value==='string'&&/^in_[A-Za-z0-9]{1,160}$/.test(value)&&! /\s/.test(value);
const fail=(code='billing_history_unavailable')=>Object.assign(Error(code==='billing_history_server_version'?'Paid invoice history is not available in this app version yet.':'Paid invoice history could not be checked. Try again.'),{code});
const date=value=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value))throw fail();
 const parsed=new Date(value);if(!Number.isFinite(+parsed)||+parsed<=0||parsed.toISOString().replace('.000Z','Z')!==value)throw fail();return value;
};
export function projectBillingInvoice(row){
 if(!row||!id(row.invoiceId)||row.number!==null&&(typeof row.number!=='string'||row.number.length>128||/[\x00-\x1f\x7f]/.test(row.number))||!Number.isSafeInteger(row.amountPaid)||row.amountPaid<0||typeof row.currency!=='string'||row.currency.length!==3||! /^[a-z]{3}$/.test(row.currency))throw fail();
 const capability=Object.hasOwn(row,'detailsHash')||Object.hasOwn(row,'pdfAvailable');
 if(capability&&(typeof row.pdfAvailable!=='boolean'||!(row.pdfAvailable===false&&row.detailsHash===null)&&(typeof row.detailsHash!=='string'||row.detailsHash.length!==64||!/^[a-f0-9]{64}$/.test(row.detailsHash))))throw fail();
 return {invoiceId:row.invoiceId,number:row.number,amountPaid:row.amountPaid,currency:row.currency,createdAt:date(row.createdAt),paidAt:row.paidAt===null?null:date(row.paidAt),detailsHash:capability?row.detailsHash:null,pdfAvailable:capability?row.pdfAvailable:false};
}
export function projectBillingHistory(value,userId,cursor=null){
 if(value?.nativeBillingHistoryVersion!==1)throw fail('billing_history_server_version');
 if(value.userId!==userId||typeof value.hasBillingProfile!=='boolean'||typeof value.hasMore!=='boolean'||!Array.isArray(value.invoices)||value.invoices.length>10||!value.hasBillingProfile&&(value.invoices.length||value.hasMore||cursor!==null)||value.hasMore&&(!value.invoices.length||value.nextCursor!==value.invoices.at(-1)?.invoiceId)||!value.hasMore&&value.nextCursor!==null)throw fail();
 const seen=new Set();const invoices=value.invoices.map(row=>{
  const checked=projectBillingInvoice(row);if(seen.has(checked.invoiceId)||checked.invoiceId===cursor)throw fail();seen.add(checked.invoiceId);return checked;
 });
 return {invoices,hasBillingProfile:value.hasBillingProfile,hasMore:value.hasMore,nextCursor:value.nextCursor};
}
export async function loadBillingHistory(client,userId,{cursor=null,fetchImpl=fetch,isCurrent=()=>true,timeoutMs=30000}={}){
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId||'')||!client?.auth?.getSession||typeof isCurrent!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0||cursor!==null&&!id(cursor))throw fail();
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw fail();};
 const auth=async()=>{check();const value=await client.auth.getSession();check();if(value?.error||!value?.data?.session?.access_token)throw sessionExpiredError();if(value.data.session.user?.id!==userId)throw accountChangedError();return value.data.session.access_token;};
 const work=(async()=>{
  const accessToken=await auth();const query=new URLSearchParams({scope:'native_billing_history',nativeBillingHistoryVersion:'1',...(cursor?{cursor}:{})});
  // GET is deliberate: older servers return harmless health JSON, never a
  // billing-portal session from an unrecognized POST action.
  const response=await fetchWithSessionRecovery({fetchImpl,url:HOME_OFFER_FLOW_ORIGIN+'/api/create-billing-portal?'+query,accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt,
   request:{method: 'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json'}}});
  check();await auth();if(response.status===401)throw sessionExpiredError();if(!response.ok||Number(response.headers?.get?.('content-length')||0)>16000)throw fail();
  const value=await response.json();check();await auth();return projectBillingHistory(value,userId,cursor);
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(fail());},timeoutMs);})]);}
 catch(error){if(['account_changed','session_expired','session_refresh_timeout','billing_history_server_version'].includes(error?.code))throw error;throw fail();}
 finally{clearTimeout(timer);controller.abort();}
}
