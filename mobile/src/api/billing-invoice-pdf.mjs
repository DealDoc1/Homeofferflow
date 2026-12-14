import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError,fetchWithSessionRecovery} from '../auth/session-recovery-fetch.mjs';
import {projectBillingInvoice} from './billing-history.mjs';
import {readBoundedPrivatePdf} from './bounded-private-pdf.mjs';
export const MAX_BILLING_PDF_BYTES=10*1024*1024;
const failure=()=>Object.assign(Error('The invoice PDF could not be confirmed. Refresh invoice history and try again.'),{code:'billing_pdf_unconfirmed'});
export async function downloadBillingInvoicePdf(client,userId,invoice,{digest,fetchImpl=fetch,isCurrent=()=>true,timeoutMs=45000,signal:externalSignal}={}){
 let row;try{row=projectBillingInvoice(invoice);}catch{throw failure();}
 if(!row.pdfAvailable||!row.detailsHash||typeof digest!=='function'||!client?.auth?.getSession||!Number.isFinite(timeoutMs)||timeoutMs<=0||typeof isCurrent!=='function'||! /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId||''))throw failure();
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer,privateResult,onAbort;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw failure();};
 const auth=async()=>{check();const value=await client.auth.getSession();check();if(value?.error||!value?.data?.session?.access_token)throw sessionExpiredError();if(value.data.session.user?.id!==userId)throw accountChangedError();return value.data.session.access_token;};
 const work=(async()=>{
  const accessToken=await auth();const query=new URLSearchParams({scope:'native_billing_invoice_pdf',nativeBillingPdfVersion:'1',invoice_id:row.invoiceId,details_hash:row.detailsHash});
  const response=await fetchWithSessionRecovery({fetchImpl,url:HOME_OFFER_FLOW_ORIGIN+'/api/create-billing-portal?'+query,accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt,
   request:{method: 'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/pdf'}}});
  check();await auth();if(response.status===401)throw sessionExpiredError();if(!response.ok)throw failure();
  const header=name=>response.headers?.get?.(name);
  const expected=header('x-hof-pdf-sha256');
  if(header('x-hof-billing-pdf-version')!=='1'||header('x-hof-invoice-id')!==row.invoiceId||header('x-hof-invoice-details-hash')!==row.detailsHash||typeof expected!=='string'||expected.length!==64||! /^[a-f0-9]{64}$/.test(expected))throw failure();
  privateResult=await readBoundedPrivatePdf(response,controller.signal,{maxBytes:MAX_BILLING_PDF_BYTES,error:failure,check});
  const length=header('content-length');if(typeof length!=='string'||! /^[0-9]+$/.test(length)||Number(length)!==privateResult.length)throw failure();
  const result=new Uint8Array(await digest(privateResult));check();
  if(result.length!==32||Array.from(result,value=>value.toString(16).padStart(2,'0')).join('')!==expected)throw failure();
  await auth();check();return privateResult;
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{onAbort=()=>{controller.abort();privateResult?.fill(0);reject(failure());};externalSignal?.addEventListener('abort',onAbort,{once:true});if(externalSignal?.aborted)onAbort();timer=setTimeout(()=>{controller.abort();privateResult?.fill(0);reject(failure());},timeoutMs);})]);}
 catch(error){privateResult?.fill(0);if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw failure();}
 finally{clearTimeout(timer);externalSignal?.removeEventListener('abort',onAbort);controller.abort();}
}
