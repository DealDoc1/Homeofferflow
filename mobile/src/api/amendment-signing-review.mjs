// Read-only owned amendment review. This module has no delivery or signing action.
import {loadStandaloneDraft,projectStandaloneDraft} from './standalone-form-drafts.mjs';
import {readBoundedPrivatePdf} from './bounded-private-pdf.mjs';
import {MAX_PREPARED_DOCUMENT_PDF_BYTES} from './prepared-documents.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError,fetchWithSessionRecovery} from '../auth/session-recovery-fetch.mjs';
export const AMENDMENT_SIGNING_PDF_MAX_BYTES=MAX_PREPARED_DOCUMENT_PDF_BYTES;
const CODE='TREC-39-11',plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const failure=()=>Object.assign(Error('The amendment signing review could not be confirmed. Reopen the same saved amendment before continuing.'),{code:'amendment_review_unavailable',customerSafe:true});
const clone=value=>JSON.parse(JSON.stringify(value));
function savedAgreement(input,userId){
 try{
  const saved=projectStandaloneDraft(input,{userId,agreementId:input?.id,formCode:CODE});
  if(saved.formCode!==CODE||!saved.canEdit||saved.documentId||saved.deliveryReserved||!['draft','failed'].includes(saved.status))throw failure();
  return saved;
 }catch{throw failure();}
}
function emailsFor(agreement,emails){
 if(!Array.isArray(emails)||emails.length!==agreement.clientNames.length||emails.some(value=>typeof value!=='string'||value.trim().length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())))throw failure();
 const values=emails.map(value=>value.trim());if(new Set(values.map(v=>v.toLowerCase())).size!==values.length)throw failure();return values;
}
export function projectAmendmentSigningReview(raw,input,userId,clientEmails=null){
 const saved=savedAgreement(input,userId),ready=clientEmails!==null,emails=ready?emailsFor(saved,clientEmails):saved.clientNames.map(()=>'');
 const labels=[...saved.answers.buyerNames.map((_,i)=>`Buyer ${i+1}`),...saved.answers.sellerNames.map((_,i)=>`Seller ${i+1}`)];
 if(!plain(raw)||raw.nativeAmendmentSigningReviewVersion!==1||raw.agreementId!==saved.id||raw.agreementVersion!==saved.version||raw.formCode!==CODE
   ||raw.applySigningOrder!==false||raw.readyForDelivery!==ready||!/^[a-f0-9]{64}$/.test(raw.packetFingerprint||'')||!Array.isArray(raw.recipients)||raw.recipients.length!==saved.clientNames.length)throw failure();
 const recipients=raw.recipients.map((row,i)=>{
  if(!plain(row)||row.id!==String(i+1)||row.name!==saved.clientNames[i]||row.email!==emails[i]||row.label!==labels[i]||row.emailEditable!==true||row.nameEditable!==false)throw failure();
  return{id:String(i+1),name:saved.clientNames[i],email:emails[i],label:labels[i],emailEditable:true,nameEditable:false};
 });
 const packet=raw.packet;
 if(!plain(packet)||!Number.isInteger(packet.pageCount)||packet.pageCount<1||packet.pageCount>1000||JSON.stringify(packet.included)!==JSON.stringify([CODE])
  ||!['informationOnly','pending','otherDocuments'].every(key=>Array.isArray(packet[key])&&packet[key].length===0))throw failure();
 return{nativeAmendmentSigningReviewVersion:1,agreementId:saved.id,agreementVersion:saved.version,formCode:CODE,applySigningOrder:false,readyForDelivery:ready,packetFingerprint:raw.packetFingerprint,
  recipients,packet:{pageCount:packet.pageCount,included:[CODE],informationOnly:[],pending:[],otherDocuments:[]},...(ready?{deliveryContacts:{clientEmails:[...emails]}}:{})};
}
function body(action,saved,emails,proof){return{action,nativeAmendmentSigningReviewVersion:1,agreementId:saved.id,expectedAgreementVersion:saved.version,...(emails?{clientEmails:emails}:{}),...(proof?{confirmedPacketFingerprint:proof}:{})};}
async function request(client,userId,input,payload,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=90000,signal}={},pdf=false){
 const expected=savedAgreement(input,userId);
 if(!client?.auth?.getSession||typeof fetchImpl!=='function'||typeof isCurrent!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('Owned amendment review adapters are required.');
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer,privateBytes;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw failure();};
 const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 const session=async()=>{check();const result=await client.auth.getSession();check();if(result?.error||!result?.data?.session?.access_token)throw sessionExpiredError();if(result.data.session.user?.id!==userId)throw accountChangedError();return result.data.session;};
 const unchanged=async()=>{check();const saved=await loadStandaloneDraft(client,userId,expected.id,{fetchImpl,isCurrent:()=>{check();return true;},timeoutMs:Math.max(1,deadlineAt-Date.now())});check();if(JSON.stringify(saved)!==JSON.stringify(expected))throw failure();};
 const work=(async()=>{
  try{
   await unchanged();const auth=await session();
   const response=await fetchWithSessionRecovery({fetchImpl,url:HOME_OFFER_FLOW_ORIGIN+'/api/admin-dashboard',accessToken:auth.access_token,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt,
    request:{method:'POST',headers:{'Content-Type':'application/json',Accept:pdf?'application/pdf':'application/json'},body:JSON.stringify(payload),credentials:'omit',redirect:'error',cache:'no-store'}});
   check();if(response.status===401)throw sessionExpiredError();if(!response.ok)throw failure();await session();
   let value;
   if(pdf){
    const headers=[['X-HomeOfferFlow-Agreement-Id',expected.id],['X-HomeOfferFlow-Agreement-Version',expected.version],['X-HomeOfferFlow-Packet-Fingerprint',payload.confirmedPacketFingerprint]];
    if(headers.some(([key,value])=>response.headers?.get?.(key)!==value))throw failure();
    const length=response.headers?.get?.('content-length');
    if(!/^[1-9]\d*$/.test(length||'')||!Number.isSafeInteger(Number(length))||Number(length)>AMENDMENT_SIGNING_PDF_MAX_BYTES)throw failure();
    privateBytes=await readBoundedPrivatePdf(response,controller.signal,{maxBytes:Number(length),error:failure,check});
    if(privateBytes.length!==Number(length))throw failure();value=privateBytes;
   }else{
    if(Number(response.headers?.get?.('content-length')||0)>64000)throw failure();value=await response.json();
   }
   check();await session();await unchanged();check();return value;
  }catch(error){privateBytes?.fill(0);throw error;}
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();privateBytes?.fill(0);reject(failure());},timeoutMs);})]);}
 catch(error){controller.abort();privateBytes?.fill(0);if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw failure();}
 finally{clearTimeout(timer);controller.abort();signal?.removeEventListener('abort',abort);}
}
export async function loadAmendmentSigningRecipients(client,userId,input,options){
 const saved=savedAgreement(input,userId),raw=await request(client,userId,saved,body('review_native_amendment_signing',saved),options);
 return projectAmendmentSigningReview(raw,saved,userId);
}
export async function prepareAmendmentSigningReview(client,userId,input,clientEmails,options){
 const saved=savedAgreement(input,userId),emails=emailsFor(saved,clientEmails),raw=await request(client,userId,saved,body('review_native_amendment_signing',saved,emails),options);
 return projectAmendmentSigningReview(raw,saved,userId,emails);
}
export async function loadConfirmedAmendmentSigningPdf(client,userId,input,review,options){
 const saved=savedAgreement(input,userId);
 if(!plain(review?.deliveryContacts)||Object.keys(review.deliveryContacts).join(',')!=='clientEmails')throw failure();
 const verified=projectAmendmentSigningReview(clone(review),saved,userId,review.deliveryContacts.clientEmails);
 if(!verified.readyForDelivery)throw failure();
 return request(client,userId,saved,body('preview_native_amendment_signing',saved,verified.deliveryContacts.clientEmails,verified.packetFingerprint),options,true);
}
