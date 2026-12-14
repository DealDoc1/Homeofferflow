import {readBoundedPrivatePdf} from './bounded-private-pdf.mjs';
import {loadDisclosureDraft,projectDisclosureDraft} from './disclosure-drafts.mjs';
import {accountChangedError,fetchWithSessionRecovery,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
export const DISCLOSURE_DRAFT_PDF_MAX_BYTES=20*1024*1024;
const unavailable=()=>Object.assign(Error('The saved disclosure PDF could not be confirmed. Reopen the disclosure before trying again.'),{code:'disclosure_pdf_unconfirmed',customerSafe:true});
// Existing owned unsigned renderer/completed-provider download. Two owned reads
// bracket transport and must equal the exact saved view. Neither route sends.
export function downloadDisclosureDraftPdf(client,userId,input,options){return downloadDisclosurePdf(client,userId,input,options,false);}
export function downloadCompletedDisclosurePdf(client,userId,input,options){return downloadDisclosurePdf(client,userId,input,options,true);}
export function downloadDisclosureSigningPdf(client,userId,input,review,options){
 if(review?.nativeDisclosureSigningVersion!==1||review.draftId!==input?.id||review.userId!==userId||review.expectedVersion!==input?.version
   ||!/^[0-9a-f]{64}$/.test(review.packetFingerprint||'')||!Array.isArray(review.recipients))return Promise.reject(unavailable());
 return downloadDisclosurePdf(client,userId,input,options,false,review);
}
export function downloadDisclosureRecoveryPdf(client,userId,input,review,options){
 if(review?.nativeDisclosureRecoveryVersion!==1||review.draftId!==input?.id||review.userId!==userId||review.expectedVersion!==input?.version
   ||!/^[0-9a-f]{64}$/.test(review.recoveryFingerprint||'')||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(review.documentId||''))return Promise.reject(unavailable());
 return downloadDisclosurePdf(client,userId,input,options,false,null,review);
}
async function downloadDisclosurePdf(client,userId,input,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=60000}={},completed,signingReview=null,recoveryReview=null){
 const expected=projectDisclosureDraft(input,{userId,draftId:input?.id});
 if(completed?(expected.status!=='signed'||expected.editable):recoveryReview?(expected.status!=='draft'||expected.editable):(expected.status!=='draft'||!expected.editable))throw unavailable();
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('A positive PDF timeout is required.');
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer,bytes;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw unavailable();};
 const same=async()=>{check();const saved=await loadDisclosureDraft(client,userId,expected.id,{fetchImpl,isCurrent:()=>{check();return true;},timeoutMs:Math.max(1,deadlineAt-Date.now())});check();if(JSON.stringify(saved)!==JSON.stringify(expected))throw unavailable();};
 const work=(async()=>{try{
  await same();check();const session=await client.auth.getSession();check();if(session.error||!session.data?.session?.access_token)throw sessionExpiredError();if(session.data.session.user?.id!==userId)throw accountChangedError();
  const path=completed?'/api/signwell-status':(signingReview||recoveryReview)?'/api/admin-dashboard':'/api/admin-dashboard?preview_seller_disclosure='+encodeURIComponent(expected.id);
  const postBody=completed?{sellerDisclosureId:expected.id,action:'download_completed_pdf'}:recoveryReview?{action:'preview_native_disclosure_recovery',nativeDisclosureRecoveryVersion:1,draftId:expected.id,expectedVersion:expected.version,recoveryFingerprint:recoveryReview.recoveryFingerprint}:signingReview?{action:'preview_native_disclosure_signing',nativeDisclosureSigningVersion:1,draftId:expected.id,expectedVersion:expected.version,signerEmails:signingReview.recipients.map(row=>row.email),packetFingerprint:signingReview.packetFingerprint}:null;
  const response=await fetchWithSessionRecovery({fetchImpl,url:HOME_OFFER_FLOW_ORIGIN+path,
   accessToken:session.data.session.access_token,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt,
   request:{method:postBody?'POST':'GET',headers:{Accept:'application/pdf',...(postBody?{'Content-Type':'application/json'}:{})},
    ...(postBody?{body:JSON.stringify(postBody)}:{}),credentials:'omit',redirect:'error'}});check();
  if(response.status===401)throw sessionExpiredError();if(!response.ok||String(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='application/pdf')throw unavailable();
  if(signingReview&&[['X-HomeOfferFlow-Disclosure-Id',expected.id],['X-HomeOfferFlow-Disclosure-Version',expected.version],['X-HomeOfferFlow-Packet-Fingerprint',signingReview.packetFingerprint]].some(([key,value])=>response.headers.get(key)!==value))throw unavailable();
  if(recoveryReview&&[['X-HomeOfferFlow-Disclosure-Id',expected.id],['X-HomeOfferFlow-Disclosure-Version',expected.version],['X-HomeOfferFlow-Document-Id',recoveryReview.documentId],['X-HomeOfferFlow-Packet-Fingerprint',recoveryReview.recoveryFingerprint]].some(([key,value])=>response.headers.get(key)!==value))throw unavailable();
  const length=response.headers.get('content-length');if(!/^[1-9]\d*$/.test(length||'')||!Number.isSafeInteger(Number(length))||Number(length)>DISCLOSURE_DRAFT_PDF_MAX_BYTES)throw unavailable();
  bytes=await readBoundedPrivatePdf(response,controller.signal,{maxBytes:Number(length),check,error:unavailable});
  check();if(bytes.length!==Number(length)||![37,80,68,70,45].every((value,index)=>bytes[index]===value))throw unavailable();
  await same();check();return bytes;
 }catch(error){bytes?.fill(0);throw error;}})();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(unavailable());},timeoutMs);})]);}
 catch(error){controller.abort();bytes?.fill(0);if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw unavailable();}
 finally{clearTimeout(timer);controller.abort();}
}
