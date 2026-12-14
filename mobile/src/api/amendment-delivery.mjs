import {projectStandaloneDraft,loadStandaloneDraft} from './standalone-form-drafts.mjs';
import {projectAmendmentSigningReview,AMENDMENT_SIGNING_PDF_MAX_BYTES} from './amendment-signing-review.mjs';
import {readBoundedPrivatePdf} from './bounded-private-pdf.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError,fetchWithSessionRecovery} from '../auth/session-recovery-fetch.mjs';
const CODE='TREC-39-11',plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value),hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const fail=(message='The amendment signing request could not be confirmed. Check the same saved amendment before continuing.',code='amendment_delivery_unconfirmed')=>Object.assign(Error(message),{code,customerSafe:true});
function saved(input,userId,recovery=false){
 let row;try{row=projectStandaloneDraft(input,{userId,agreementId:input?.id,formCode:CODE});}catch{throw fail();}
 if(row.formCode!==CODE||!['draft','failed'].includes(row.status)||(recovery?(!row.documentId||!row.deliveryReserved):(row.documentId||row.deliveryReserved||!row.canEdit)))throw fail();return row;
}
export function projectAmendmentDeliveryReview(value,agreement,userId){
 const row=saved(agreement,userId),contacts=value?.deliveryContacts;
 if(value?.readyForDelivery===true&&(!plain(contacts)||Object.keys(contacts).join(',')!=='clientEmails'))throw fail();
 return projectAmendmentSigningReview(value,row,userId,value?.readyForDelivery===true?contacts.clientEmails:null);
}
export function projectAmendmentRecoveryReview(value,input,userId){
 const row=saved(input,userId,true),labels=[...row.answers.buyerNames.map((_,i)=>`Buyer ${i+1}`),...row.answers.sellerNames.map((_,i)=>`Seller ${i+1}`)];
 if(!plain(value)||value.nativeAmendmentDeliveryVersion!==1||value.nativeAmendmentSigningReviewVersion!==1||value.recoveryProtocolVersion!==1||value.readyForDelivery!==true||value.agreementId!==row.id||value.agreementVersion!==row.version||value.formCode!==CODE||value.documentId!==row.documentId||value.applySigningOrder!==false||!hex(value.packetFingerprint)||!hex(value.requestFingerprint)||!Array.isArray(value.recipients)||value.recipients.length!==row.clientNames.length)throw fail();
 const recipients=value.recipients.map((r,i)=>{
  if(!plain(r)||r.id!==String(i+1)||r.name!==row.clientNames[i]||r.label!==labels[i]||r.emailEditable!==false||r.nameEditable!==false||typeof r.email!=='string'||r.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email))throw fail();return{id:r.id,name:r.name,email:r.email,label:labels[i],emailEditable:false,nameEditable:false};
 });
 if(new Set(recipients.map(r=>r.email.toLowerCase())).size!==recipients.length)throw fail();
 const p=value.packet;if(!plain(p)||!Number.isInteger(p.pageCount)||p.pageCount<1||p.pageCount>1000||JSON.stringify(p.included)!==JSON.stringify([CODE])||!['informationOnly','pending','otherDocuments'].every(key=>Array.isArray(p[key])&&p[key].length===0))throw fail();
 return{nativeAmendmentDeliveryVersion:1,nativeAmendmentSigningReviewVersion:1,recoveryProtocolVersion:1,readyForDelivery:true,agreementId:row.id,agreementVersion:row.version,formCode:CODE,documentId:row.documentId,requestFingerprint:value.requestFingerprint,applySigningOrder:false,packetFingerprint:value.packetFingerprint,recipients,packet:{pageCount:p.pageCount,included:[CODE],informationOnly:[],pending:[],otherDocuments:[]}};
}
async function request(client,userId,path,body,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=90000,signal}={},mutating=false,consume=null){
 if(!client?.auth?.getSession||typeof fetchImpl!=='function'||typeof isCurrent!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('Amendment delivery adapters are required.');
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer,privateBytes,attempted=false;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw fail();};
 const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 const session=async()=>{check();const result=await client.auth.getSession();check();if(result?.error||!result?.data?.session?.access_token)throw sessionExpiredError();if(result.data.session.user?.id!==userId)throw accountChangedError();return result.data.session;};
 const work=(async()=>{try{
  const auth=await session();check();const init={method:body?'POST':'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:consume?'application/pdf':'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})};
  if(init.body?.length>64000)throw fail();
  attempted=mutating;
  // A signing POST is dispatched once. A 401 never replays it with a new token.
  const response=mutating?await fetchImpl(HOME_OFFER_FLOW_ORIGIN+path,{...init,headers:{...init.headers,Authorization:`Bearer ${auth.access_token}`},signal:controller.signal}):await fetchWithSessionRecovery({fetchImpl,url:HOME_OFFER_FLOW_ORIGIN+path,request:init,accessToken:auth.access_token,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt});
  check();if(response.status===401)throw sessionExpiredError();await session();if(!response.ok)throw fail();
  if(!consume&&Number(response.headers?.get?.('content-length')||0)>64000)throw fail();
  const value=consume?await consume(response,controller.signal,check):await response.json();if(value instanceof Uint8Array)privateBytes=value;
  check();await session();return value;
 }catch(error){privateBytes?.fill(0);throw error;}})();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();privateBytes?.fill(0);reject(fail());},timeoutMs);})]);}
 catch(error){controller.abort();privateBytes?.fill(0);const safe=['account_changed','session_expired','session_refresh_timeout'].includes(error?.code)?error:fail();if(attempted)safe.deliveryUnconfirmed=true;throw safe;}
 finally{clearTimeout(timer);controller.abort();signal?.removeEventListener('abort',abort);}
}
async function capability(client,userId,recovery,options){
 const value=await request(client,userId,'/api/admin-dashboard?scope=approved_brokerage_sources',null,options);
 if(value?.nativeAmendmentDeliveryVersion!==1||recovery&&value.nativeAmendmentRecoveryVersion!==1)throw fail('Amendment signature delivery is not available in this app version. Keep the saved amendment.','amendment_delivery_server_version');
}
function receipt(value,row,review,recovery=false){
 const r=value?.signwell;
 if(value?.status!=='ok'||r?.ok!==true||r.nativeAmendmentDeliveryVersion!==1||r.nativeAmendmentSigningReviewVersion!==1||r.agreementId!==row.id||r.reviewedAgreementVersion!==row.version||r.formCode!==CODE||r.packetFingerprint!==review.packetFingerprint||r.deliveryConfirmed!==true||!['sent','signed'].includes(r.deliveryState)||typeof r.documentId!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(r.documentId)||r.recipientCount!==review.recipients.length||typeof r.testMode!=='boolean'||recovery&&(r.recoveryProtocolVersion!==1||r.requestFingerprint!==review.requestFingerprint||r.documentId!==review.documentId||r.recovered!==true))throw fail();
 return{agreementId:row.id,documentId:r.documentId,deliveryState:r.deliveryState,recipientCount:r.recipientCount,testMode:r.testMode,confirmed:true,...(recovery?{recovered:true}:{})};
}
export async function sendAmendmentPacket(client,userId,input,prepared,{confirmed=false,...options}={}){
 if(confirmed!==true)throw fail('Confirm the reviewed amendment and every signing recipient before sending.','amendment_confirmation_required');
 const row=saved(input,userId),review=projectAmendmentDeliveryReview(prepared,row,userId);if(!review.readyForDelivery)throw fail();
 const body={action:'send_native_amendment_for_signature',nativeAmendmentDeliveryVersion:1,nativeAmendmentSigningReviewVersion:1,agreementId:row.id,expectedAgreementVersion:row.version,clientEmails:review.deliveryContacts.clientEmails,confirmedRecipients:review.recipients.map(({id,name,email})=>({id,name,email})),confirmedPacketFingerprint:review.packetFingerprint,confirmed:true};
 await capability(client,userId,false,options);
 try{return receipt(await request(client,userId,'/api/admin-dashboard',body,{timeoutMs:120000,...options},true),row,review);}catch(error){error.deliveryUnconfirmed=true;throw error;}
}
function recoveryBody(action,row,review=null){return{action,nativeAmendmentDeliveryVersion:1,nativeAmendmentSigningReviewVersion:1,recoveryProtocolVersion:1,agreementId:row.id,expectedAgreementVersion:row.version,expectedDocumentId:row.documentId,...(review?{expectedRequestFingerprint:review.requestFingerprint,confirmedPacketFingerprint:review.packetFingerprint}:{})};}
export async function prepareAmendmentRecovery(client,userId,input,options){
 const row=saved(input,userId,true);await capability(client,userId,true,options);return projectAmendmentRecoveryReview(await request(client,userId,'/api/admin-dashboard',recoveryBody('review_native_amendment_recovery',row),options),row,userId);
}
export async function loadAmendmentRecoveryPdf(client,userId,input,prepared,options={}){
 const row=saved(input,userId,true),review=projectAmendmentRecoveryReview(prepared,row,userId);
 const unchanged=async()=>{if(options.isCurrent&&!options.isCurrent())throw accountChangedError();const current=await loadStandaloneDraft(client,userId,row.id,options);if(JSON.stringify(current)!==JSON.stringify(row))throw fail();};
 await unchanged();await capability(client,userId,true,options);let bytes;
 try{
  bytes=await request(client,userId,'/api/admin-dashboard',recoveryBody('preview_native_amendment_recovery',row,review),options,false,async(response,signal,check)=>{
   for(const [key,value]of [['Agreement-Id',row.id],['Agreement-Version',row.version],['Packet-Fingerprint',review.packetFingerprint],['Document-Id',row.documentId],['Request-Fingerprint',review.requestFingerprint]])if(response.headers?.get?.('X-HomeOfferFlow-'+key)!==value)throw fail();
   const length=response.headers?.get?.('content-length');if(!/^[1-9]\d*$/.test(length||'')||!Number.isSafeInteger(Number(length))||Number(length)>AMENDMENT_SIGNING_PDF_MAX_BYTES)throw fail();
   const copy=await readBoundedPrivatePdf(response,signal,{maxBytes:Number(length),check,error:fail});if(copy.length!==Number(length)){copy.fill(0);throw fail();}return copy;
  });
  await unchanged();return bytes;
 }catch(error){bytes?.fill(0);throw error;}
}
export async function recoverAmendmentPacket(client,userId,input,prepared,{confirmed=false,...options}={}){
 if(confirmed!==true)throw fail('Confirm recovery of this existing amendment request before sending.','amendment_confirmation_required');
 const row=saved(input,userId,true),review=projectAmendmentRecoveryReview(prepared,row,userId);await capability(client,userId,true,options);
 const body={...recoveryBody('recover_native_amendment_for_signature',row,review),confirmed:true,confirmedRecipients:review.recipients.map(({id,name,email})=>({id,name,email}))};
 try{return receipt(await request(client,userId,'/api/admin-dashboard',body,{timeoutMs:120000,...options},true),row,review,true);}catch(error){error.deliveryUnconfirmed=true;throw error;}
}
export async function checkAmendmentSigningStatus(client,userId,agreementId,options){
 const before=await loadStandaloneDraft(client,userId,agreementId,options);if(before?.formCode!==CODE||!before.documentId)throw fail();
 const value=await request(client,userId,'/api/signwell-status',{agreementId},options),states={'Awaiting Buyer Signature':'sent',Viewed:'sent','Partially Signed':'sent','Buyer Signatures Complete':'signed',Declined:'void',Expired:'void',Cancelled:'void','Draft - not sent':'draft'},status=states[value?.status];
 if(value?.ok!==true||value.agreementId!==agreementId||value.documentId!==before.documentId||!status)throw fail();
 const agreement=await loadStandaloneDraft(client,userId,agreementId,options);if(agreement?.formCode!==CODE||agreement.documentId!==before.documentId||(status==='sent'?!['sent','signed'].includes(agreement.status):agreement.status!==status))throw fail();
 return{agreementId,documentId:before.documentId,deliveryState:agreement.status==='signed'?'signed':status,agreement};
}

// A native entry is advertised only after draft, delivery and recovery protocols
// are all supported. Source authorization remains enforced by the saved workflow.
export async function loadNativeAmendmentAvailability(client,userId,options){
 const value=await request(client,userId,'/api/admin-dashboard?scope=approved_brokerage_sources',null,options);
 return{available:value?.nativeAmendmentDraftVersion===1&&value.nativeAmendmentDeliveryVersion===1&&value.nativeAmendmentRecoveryVersion===1&&Array.isArray(value.sources)};
}
