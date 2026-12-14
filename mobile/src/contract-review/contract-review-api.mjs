import {projectContractTerms} from './contract-offer-terms.mjs';
import {largeContractCapability,uploadNativeContract,LARGE_CONTRACT_PDF_MAX_BYTES} from './native-contract-upload.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError, sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
export const CONTRACT_PDF_MAX_BYTES = 3 * 1024 * 1024;
const keys = ['water', 'broker_compensation', 'addenda', 'seller_disclosure', 'dates', 'execution'];
const labels = ['Water disclosure (§7I)', 'Broker compensation (§12B)', 'Addenda and notices (§22)', 'Seller’s Disclosure Notice', 'Dates and deadlines', 'Signature and initial lines'];
const fail = (message, code) => Object.assign(new Error(message), {code});
export function validateContractPdf(bytes,{maxBytes=CONTRACT_PDF_MAX_BYTES}={}) {
  if(![CONTRACT_PDF_MAX_BYTES,LARGE_CONTRACT_PDF_MAX_BYTES].includes(maxBytes))throw TypeError('A supported contract PDF limit is required.');
  if (!(bytes instanceof Uint8Array) || bytes.length < 5 || bytes.length > maxBytes ||
      String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') throw fail(`Choose a valid PDF up to ${maxBytes/(1024*1024)} MB.`, 'contract_pdf_invalid');
  return bytes;
}
export function projectContractReview(value, {expectedPdfSha256} = {}) {
  if (!Number.isInteger(value?.pageCount) || value.pageCount < 1 || value.pageCount > 100 || !Array.isArray(value.checks)) throw fail('The review response could not be verified.', 'contract_review_invalid');
  if (['unsupported', 'unreadable'].includes(value.form) && value.checks.length === 0) return {form:value.form, pageCount:value.pageCount, checks:[]};
  if (value.form !== 'texas_resale' || value.checks.length !== keys.length) throw fail('The review response could not be verified.', 'contract_review_invalid');
  const rows = new Map();
  for (const row of value.checks) {
    if (!keys.includes(row?.key) || rows.has(row.key) || !['observed','needs_review','not_visible'].includes(row.status) ||
        !(row.page === null && row.status === 'not_visible' || Number.isInteger(row.page) && row.page > 0 && row.page <= value.pageCount) ||
        typeof row.note !== 'string' || !row.note.trim() || row.note.length > 320) throw fail('The review response could not be verified.', 'contract_review_invalid');
    rows.set(row.key, {key:row.key,label:labels[keys.indexOf(row.key)],status:row.status,page:row.page,note:row.note.trim()});
  }
  const projected={form:value.form,pageCount:value.pageCount,checks:keys.map(key=>rows.get(key))};
  if(expectedPdfSha256&&value.contractTermReviewVersion!==1)throw fail('Extracted terms were not returned. Reopen contract review.','contract_terms_invalid');
  if(value.contractTermReviewVersion===1){
    const termReview=projectContractTerms(value.termReview,value.pageCount);
    if(!expectedPdfSha256||termReview.pdfSha256!==expectedPdfSha256)throw fail('The extracted terms do not match the selected PDF.','contract_terms_invalid');
    projected.contractTermReviewVersion=1;projected.termReview=termReview;
  }
  return projected;
}
export function createContractReviewApi({client,fetchImpl=fetch,timeoutMs=60000,largeTimeoutMs=180000,digest=null}) {
  if (!client?.auth?.getSession || typeof fetchImpl !== 'function' || !Number.isFinite(timeoutMs) || timeoutMs <= 0 || !Number.isFinite(largeTimeoutMs) || largeTimeoutMs<=0 || digest!==null&&typeof digest!=='function') throw TypeError('Contract review adapters are required.');
  const largeReady=()=>typeof digest==='function'&&typeof client.storage?.from==='function';
  return async function request({userId,isCurrent,bytes,consent=false,signal,termReviewVersion}) {
    const posting=bytes!==undefined,large=posting&&bytes?.length>CONTRACT_PDF_MAX_BYTES;
    if(posting){validateContractPdf(bytes,{maxBytes:largeReady()?LARGE_CONTRACT_PDF_MAX_BYTES:CONTRACT_PDF_MAX_BYTES});if(consent!==true)throw fail('Confirm permission to send this PDF to Google Gemini.','contract_consent_required');}
    const controller=new AbortController(),budget=large?largeTimeoutMs:timeoutMs,deadline=Date.now()+budget;let timer,attempted=false;
    let includeTerms=termReviewVersion===1&&typeof digest==='function';
    const check=()=>{if(!isCurrent?.())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadline)throw fail('The request took too long.','contract_review_timeout');};
    const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
    const session=async()=>{check();const result=await client.auth.getSession();check();const value=result?.data?.session;if(result?.error||!value?.access_token)throw sessionExpiredError();if(value.user?.id!==userId)throw accountChangedError();return value;};
    const send=async(body=null,json=false)=>{
      const auth=await session();check();
      if(body&&(!json||body.action==='review_upload'))attempted=true;
      const response=await fetchImpl(`${HOME_OFFER_FLOW_ORIGIN}/api/ai-offer-review?mode=contract-review`,{method:body?'POST':'GET',cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal,
        headers:{Authorization:`Bearer ${auth.access_token}`,...(body?{'Content-Type':json?'application/json':'application/pdf','X-HOF-Contract-Consent':'true',...(includeTerms?{'X-HOF-Contract-Term-Review':'1'}:{})}:{})},
        ...(body?{body:json?JSON.stringify({contractUploadVersion:1,...body}):body}:{})});
      check();if(response.status===401)throw sessionExpiredError();await session();
      if(!response.ok){const messages={403:'An agent account is required to review a contract.',413:'This PDF exceeds the review allowance. Choose fewer relevant pages or a smaller PDF.',429:'The contract review limit was reached. Try again later.',503:'Contract review is unavailable right now.'};throw fail(messages[response.status]||'The contract could not be reviewed. Verify the original PDF.','contract_review_unavailable');}
      if(Number(response.headers?.get?.('Content-Length')||0)>524288)throw fail('The review response could not be verified.','contract_review_invalid');
      const value=await response.json();check();await session();return value;
    };
    const work=(async()=>{
      if(!posting){const value=await send();if(value?.available!==true)throw fail('Contract review is unavailable right now.','contract_review_unavailable');return {available:true,...(largeReady()&&largeContractCapability(value)?{contractUploadVersion:1,maxPdfBytes:LARGE_CONTRACT_PDF_MAX_BYTES,maxPdfPages:100}:{}),...(value.contractTermReviewVersion===1&&typeof digest==='function'?{contractTermReviewVersion:1}:{})};}
      let expectedPdfSha256;
      if(includeTerms){
        const copy=bytes.slice();let hash;
        try{hash=new Uint8Array(await digest(copy));check();if(hash.length!==32)throw fail('The PDF could not be verified.','contract_terms_invalid');expectedPdfSha256=Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');}
        finally{copy.fill(0);hash?.fill(0);}
      }
      if(!large)return projectContractReview(await send(bytes.slice().buffer),{expectedPdfSha256});
      const capability=await send();check();if(includeTerms&&capability.contractTermReviewVersion!==1)throw fail('PDF term review changed. Reopen the review workspace.','contract_terms_invalid');if(!largeContractCapability(capability))throw fail('Larger contract uploads are unavailable right now. Choose a PDF up to 3 MB.','contract_upload_unavailable');
      return projectContractReview(await uploadNativeContract({bytes,userId,client,digest,sendJson:body=>send(body,true),check,signal:controller.signal}),{expectedPdfSha256});
    })();
    try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(fail('The request took too long.','contract_review_timeout'));},budget);})]);}
    catch(error){if(['account_changed','session_expired'].includes(error?.code))throw error;if(attempted)throw fail('The review could not be confirmed. It may have used a review allowance. No automatic retry was sent.','contract_review_unconfirmed');if(['contract_upload_unconfirmed','contract_upload_unavailable'].includes(error?.code))throw error;if(large&&posting)throw fail('The PDF could not be uploaded or verified. No AI review was requested. Choose the PDF again to retry.','contract_upload_unconfirmed');throw fail('Contract review is unavailable. Check your connection and try again.','contract_review_unavailable');}
    finally{clearTimeout(timer);controller.abort();signal?.removeEventListener('abort',abort);}
  };
}
