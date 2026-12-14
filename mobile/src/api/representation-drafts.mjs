import {readBoundedPrivatePdf} from './bounded-private-pdf.mjs';
import {standaloneDraftId} from '../data/standalone-draft-id.mjs';
import {accountChangedError,fetchWithSessionRecovery,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {representationValidationError} from '../representation/representation-validation-feedback.mjs';
import {buildRepresentationPacketSelection,projectRepresentationPacket,representationPacketMatches} from '../representation/representation-packet-selection.mjs';
import {projectIabsDocument} from './iabs-profile.mjs';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const REPRESENTATION_CODES=Object.freeze(['TXR-1507','TXR-1501']);
const FORM_KEYS={
 'TXR-1507':['marketArea','termStart','termEnd','serviceLevel','showingFee','intermediary','signerPlan'],
 'TXR-1501':['marketArea','termStart','termEnd','clientAddress','clientCityStateZip','clientPhone','clientEmail','retainerAmount','retainerTreatment','protectionDays','paymentCounty','intermediary','signerPlan']
};
const FEE_KEYS=['purchasePercentage','purchaseFlatFee','leaseOneMonthPercentage','leaseTotalRentsPercentage','leaseFlatFee'];
const ANSWER_KEYS=new Set(['market_area','term_start','term_end','service_level','showing_fee','intermediary','signer_plan','purchase_percentage','purchase_flat_fee','lease_one_month_percentage','lease_total_rents_percentage','lease_flat_fee','client_address','client_city_state_zip','client_phone','client_email','retainer_amount','retainer_treatment','protection_days','payment_county','signing_map_revision','_hof_creation_fingerprint_v1']);
const error=(message,code)=>Object.assign(new Error(message),{code,customerSafe:true});
const unavailable=()=>error('The agreement could not be confirmed. Check your saved documents before starting another.','representation_unconfirmed');
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const scalar=value=>value===null||typeof value==='string'&&value.length<=4096||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value);
// Website FormData sends monetary/numeric entries as text, including explicit zero.
const entry=value=>{if(!scalar(value)||typeof value==='boolean')throw unavailable();return typeof value==='number'?String(value):value;};
const string=(value,max=180)=>typeof value==='string'&&value.length<=max;
const validId=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
export function representationDraftId(userId,requestId,uuidV5){
 try{return standaloneDraftId(userId,requestId,uuidV5);}catch{throw unavailable();}
}
export function buildRepresentationCreate(formCode,sourceId,requestId,answers){
 if(!REPRESENTATION_CODES.includes(formCode)||!validId(sourceId)||!validId(requestId)||!plain(answers)||!Array.isArray(answers.clientNames)||!answers.clientNames.length||answers.clientNames.length>2||answers.clientNames.some(name=>!string(name,200)||!name.trim()))throw error('Review the client names and choose an available agreement.','invalid_representation');
 const body={action:`create_txr_${formCode.slice(4)}_draft`,formCode,formSourceId:sourceId,requestId,clientNames:[...answers.clientNames]};
 for(const key of FORM_KEYS[formCode])if(answers[key]!==undefined){body[key]=entry(answers[key]);}
 if(answers.compensation!==undefined){if(!plain(answers.compensation))throw unavailable();body.compensation={};for(const key of FEE_KEYS)if(answers.compensation[key]!==undefined){body.compensation[key]=entry(answers.compensation[key]);}}
 if(answers.documentPackage!==undefined){const selection=buildRepresentationPacketSelection(answers.documentPackage);if(selection)body.documentPackage=selection;}
 return body;
}
export function projectRepresentationSource(row,{userId,agreementId,formCode}={}){
 if(!plain(row)||row.id!==agreementId||row.agent_user_id!==userId||!REPRESENTATION_CODES.includes(row.form_code)||formCode&&row.form_code!==formCode||!validId(row.form_source_id)||!string(row.source_revision,100)||!row.source_revision||!Array.isArray(row.client_names)||row.client_names.length<1||row.client_names.length>2||row.client_names.some(name=>!string(name,200))||!plain(row.agreement_data)||!string(row.status,100)||!row.status||row.signwell_document_id!=null&&row.signwell_document_id!==''&&!/^[A-Za-z0-9_-]{1,180}$/.test(row.signwell_document_id)||!string(row.updated_at,128)||!row.updated_at)throw unavailable();
 const answers={};for(const key of ANSWER_KEYS)if(row.agreement_data[key]!==undefined){if(!scalar(row.agreement_data[key]))throw unavailable();answers[key]=row.agreement_data[key];}
 const documentPackage=projectRepresentationPacket(row.agreement_data.document_package,answers.signer_plan);
 return {id:row.id,userId:row.agent_user_id,formCode:row.form_code,sourceId:row.form_source_id,sourceRevision:row.source_revision,clientNames:[...row.client_names],answers,documentPackage,status:row.status,signingStatus:string(row.signwell_status,100)?row.signwell_status:null,documentId:string(row.signwell_document_id,180)?row.signwell_document_id:null,version:row.updated_at};
}
async function request(client,userId,path,body,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=20000}={},consume=null){
 if(!client?.auth||!validId(userId))throw sessionExpiredError();
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('A positive agreement timeout is required.');
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer,validationFailure,privateResult;
 const check=async()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw unavailable();const result=await client.auth.getSession();if(!isCurrent())throw accountChangedError();if(result.error||!result.data?.session?.access_token)throw sessionExpiredError();if(result.data.session.user?.id!==userId)throw accountChangedError();return result.data.session.access_token;};
 try{return await Promise.race([(async()=>{
  const token=await check(),response=await fetchWithSessionRecovery({fetchImpl,url:HOME_OFFER_FLOW_ORIGIN+path,accessToken:token,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt,request:{method:body?'POST':'GET',credentials:'omit',headers:{Accept:consume?'application/pdf':'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}});
  if(response.status===401)throw sessionExpiredError();
  await check();
  const value=consume&&response.ok?await consume(response,controller.signal):await response.json();
  if(value instanceof Uint8Array)privateResult=value;
  try{await check();if(controller.signal.aborted||Date.now()>=deadlineAt)throw unavailable();}
  catch(cause){if(value instanceof Uint8Array)value.fill(0);throw cause;}
  if(response.status===404&&!body)return null;
  if(response.status===400&&body&&!consume){validationFailure=representationValidationError(value?.error);if(validationFailure)throw validationFailure;}
  if(!response.ok)throw unavailable();return value;
 })(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();privateResult?.fill(0);reject(unavailable());},timeoutMs);})]);}
 catch(cause){privateResult?.fill(0);if(['account_changed','session_expired','session_refresh_timeout'].includes(cause?.code))throw cause;
  if(validationFailure&&cause===validationFailure)throw validationFailure;
  throw unavailable();}finally{clearTimeout(timer);}
}
export async function loadRepresentationCatalog(client,userId,options){
 const value=await request(client,userId,'/api/admin-dashboard?scope=approved_brokerage_sources',null,options);
 if(value?.representationDraftRequestVersion!==1)throw error('Representation agreements are not available in this app version yet. Your saved documents are unchanged.','representation_server_version');
 if(!Array.isArray(value.sources)||value.sources.length>500)throw unavailable();
 const packetEnabled=value.representationPackageVersion===1,seen=new Set(),sources=[];let noticeSource=null;
 for(const row of value.sources){if(!REPRESENTATION_CODES.includes(row?.form_code)&&!(packetEnabled&&row?.form_code==='TXR-1506'))continue;
  if(!validId(row.id)||row.status!=='approved'||row.authorization_attested!==true||!string(row.source_revision,100)||!row.source_revision||seen.has(row.form_code))throw unavailable();
  seen.add(row.form_code);const source={id:row.id,formCode:row.form_code,revision:row.source_revision};
  if(row.form_code==='TXR-1506')noticeSource=source;else sources.push(source);
 }return {sources,packetEnabled,noticeSource};
}
export async function loadRepresentationSources(client,userId,options){return (await loadRepresentationCatalog(client,userId,options)).sources;}
export async function loadRepresentationIabs(client,userId,options){
 const value=await request(client,userId,'/api/admin-dashboard?scope=agent_iabs_profile',null,options);
 const row=projectIabsDocument(value?.document,userId);
 if(row&&!validId(row.id))throw unavailable();
 return row?{documentId:row.id,updatedAt:row.updated_at,filename:row.original_filename,byteSize:row.byte_size}:null;
}
export async function saveRepresentationDraft(client,userId,{formCode,sourceId,requestId,answers},{uuidV5,...options}={}){
 const expected=representationDraftId(userId,requestId,uuidV5),body=buildRepresentationCreate(formCode,sourceId,requestId,answers);
 // Fresh capability/source check prevents a native write against legacy servers
 // that ignored the request ID. The create handler revalidates source authority.
 const catalog=await loadRepresentationCatalog(client,userId,options),sources=catalog.sources;
 if(!sources.some(source=>source.id===sourceId&&source.formCode===formCode))throw error('Choose an available representation agreement before saving.','representation_source_unavailable');
 if(body.documentPackage){
  if(!catalog.packetEnabled)throw Object.assign(error('Packet document selection is not available yet. Your choices are still here.','representation_packet_unavailable'),{validationKey:'packet_unavailable'});
  const notice=body.documentPackage.informationNotice;
  if(notice&&(!catalog.noticeSource||notice.formSourceId!==catalog.noticeSource.id||notice.expectedSourceRevision!==catalog.noticeSource.revision))throw Object.assign(error('The General Information source changed. Refresh document availability and select it again.','representation_packet_source_changed'),{validationKey:'packet_notice_client'});
 }
 const value=await request(client,userId,'/api/admin-dashboard',body,options);
 const agreement=projectRepresentationSource(value?.draft,{userId,agreementId:expected,formCode});
 if(body.documentPackage&&!representationPacketMatches(agreement.documentPackage,body.documentPackage))throw unavailable();
 if(agreement.sourceId!==sourceId||!/^[0-9a-f]{64}$/.test(agreement.answers._hof_creation_fingerprint_v1||''))throw unavailable();return agreement;
}
export async function loadRepresentationDraft(client,userId,agreementId,options){
 if(!validId(agreementId))throw unavailable();
 const value=await request(client,userId,'/api/admin-dashboard?'+new URLSearchParams({scope:'representation_agreement_source',agreement_id:agreementId}),null,options);
 return value===null?null:projectRepresentationSource(value.agreement,{userId,agreementId});
}
export const MAX_REPRESENTATION_PDF_BYTES=5*1024*1024;
export async function loadRepresentationPdf(client,userId,{agreementId,pdfKind},options){
 if(!validId(agreementId)||!['draft','completed'].includes(pdfKind))throw unavailable();
 const completed=pdfKind==='completed';
 return request(client,userId,completed?'/api/signwell-status':'/api/admin-dashboard?'+new URLSearchParams({preview_agreement:agreementId}),
  completed?{agreementId,action:'download_completed_pdf'}:null,options,async (response,signal)=>{
  return readBoundedPrivatePdf(response,signal,{maxBytes:MAX_REPRESENTATION_PDF_BYTES,error:unavailable});
  });
}

function reviewAgreement(agreement,userId,tracked=false){
 if(!plain(agreement)||agreement.userId!==userId||!validId(agreement.id)||!REPRESENTATION_CODES.includes(agreement.formCode)||!string(agreement.version,128)||!/^\d{4}-\d\d-\d\dT[0-9:.]+(?:Z|[+-]\d\d:\d\d)$/.test(agreement.version)||!['draft','failed'].includes(agreement.status)||(tracked?typeof agreement.documentId!=='string'||!/^[-A-Za-z0-9_]{1,180}$/.test(agreement.documentId):agreement.documentId)||!Array.isArray(agreement.clientNames)||agreement.clientNames.length<1||agreement.clientNames.length>2||!['clients_and_associate','clients_and_broker'].includes(agreement.answers?.signer_plan))throw unavailable();
}
function projectSigningReview(value,agreement,userId,tracked=false){
 reviewAgreement(agreement,userId,tracked);
 if(!plain(value)||value.reviewProtocolVersion!==1||value.agreementId!==agreement.id||value.agreementVersion!==agreement.version||value.formCode!==agreement.formCode||value.applySigningOrder!==false||!/^[0-9a-f]{64}$/.test(value.packetFingerprint||''))throw unavailable();
 if(value.readyForDelivery!==undefined&&value.readyForDelivery!==true)throw unavailable();
 const professional=agreement.answers.signer_plan==='clients_and_associate'?'associate':'broker',expectedIds=[...agreement.clientNames.map((_,i)=>String(i+1)),professional];
 if(!Array.isArray(value.recipients)||value.recipients.length!==expectedIds.length)throw unavailable();
 const recipients=value.recipients.map((r,index)=>{
  if(!plain(r)||r.id!==expectedIds[index]||!string(r.name,200)||!string(r.email,254)||!string(r.label,200)||!r.label||typeof r.emailEditable!=='boolean'||r.nameEditable!==undefined&&typeof r.nameEditable!=='boolean')throw unavailable();
  if(index<agreement.clientNames.length&&(r.name!==agreement.clientNames[index]||r.emailEditable!==!tracked||r.nameEditable===true))throw unavailable();
  if(r.id==='associate'&&(!r.name||!r.email||r.emailEditable!==false||r.nameEditable===true))throw unavailable();
  return {id:r.id,name:r.name,email:r.email,label:r.label,emailEditable:r.emailEditable,nameEditable:r.nameEditable===true};
 });
 if(tracked&&(value.recoveryProtocolVersion!==1||value.readyForDelivery!==true||value.documentId!==agreement.documentId||!/^[0-9a-f]{64}$/.test(value.requestFingerprint||'')||recipients.some(r=>r.emailEditable||r.nameEditable||!r.name||!/^\S+@\S+\.\S+$/.test(r.email))||new Set(recipients.map(r=>r.email.toLowerCase())).size!==recipients.length))throw unavailable();
 const p=value.packet,selected=agreement.documentPackage,expected=[agreement.formCode,...(selected?.informationNotice?['TXR-1506']:[]),...(selected?.includeAgentIabs?['IABS']:[])],informationOnly=selected?.includeAgentIabs?['IABS']:[];
 if(!plain(p)||!Number.isInteger(p.pageCount)||p.pageCount<1||p.pageCount>1000||JSON.stringify(p.included)!==JSON.stringify(expected)||JSON.stringify(p.informationOnly)!==JSON.stringify(informationOnly)||!Array.isArray(p.pending)||p.pending.length||!Array.isArray(p.otherDocuments)||p.otherDocuments.length)throw unavailable();
 return {reviewProtocolVersion:1,agreementId:agreement.id,agreementVersion:agreement.version,formCode:agreement.formCode,applySigningOrder:false,...(value.readyForDelivery===true?{readyForDelivery:true}:{}),...(tracked?{recoveryProtocolVersion:1,documentId:value.documentId,requestFingerprint:value.requestFingerprint}:{}),packetFingerprint:value.packetFingerprint,recipients,packet:{pageCount:p.pageCount,included:[...expected],informationOnly:[...informationOnly],pending:[],otherDocuments:[]}};
}
export function projectRepresentationSigningReview(value,agreement,userId){return projectSigningReview(value,agreement,userId);}
export function projectRepresentationRecoveryReview(value,agreement,userId){return projectSigningReview(value,agreement,userId,true);}
export async function loadRepresentationSigningReview(client,userId,agreement,options){
 reviewAgreement(agreement,userId);
 const snapshot=JSON.parse(JSON.stringify(agreement));
 const value=await request(client,userId,'/api/admin-dashboard?'+new URLSearchParams({scope:'standalone_signing_recipients',agreement_id:snapshot.id,review_packet:'1',expected_version:snapshot.version}),null,options);
 return projectRepresentationSigningReview(value,snapshot,userId);
}
export async function loadRepresentationSigningPdf(client,userId,agreement,review,options){
 const verified=projectRepresentationSigningReview(review,agreement,userId);
 return request(client,userId,'/api/admin-dashboard?'+new URLSearchParams({preview_agreement:verified.agreementId,review_packet:'1',expected_version:verified.agreementVersion,packet_fingerprint:verified.packetFingerprint}),null,options,async (response,signal)=>{
  for(const [header,expected] of [['X-HomeOfferFlow-Agreement-Id',verified.agreementId],['X-HomeOfferFlow-Agreement-Version',verified.agreementVersion],['X-HomeOfferFlow-Packet-Fingerprint',verified.packetFingerprint]])if(response.headers?.get?.(header)!==expected)throw unavailable();
  return readBoundedPrivatePdf(response,signal,{maxBytes:MAX_REPRESENTATION_PDF_BYTES,error:unavailable});
 });
}

function deliveryContacts(agreement,contacts){
 const email=value=>typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
 if(!plain(contacts)||!Array.isArray(contacts.clientEmails)||contacts.clientEmails.length!==agreement.clientNames.length||contacts.clientEmails.some(value=>!email(value)))throw unavailable();
 const clientEmails=contacts.clientEmails.map(value=>value.trim());if(new Set(clientEmails.map(value=>value.toLowerCase())).size!==clientEmails.length)throw unavailable();
 let brokerSigner;
 if(contacts.brokerSigner!=null){const b=contacts.brokerSigner;if(agreement.answers.signer_plan!=='clients_and_broker'||!plain(b)||!string(b.name,120)||!b.name.trim()||/[\x00-\x1f]/.test(b.name)||!email(b.email))throw unavailable();brokerSigner={name:b.name.trim(),email:b.email.trim()};}
 return {clientEmails,...(brokerSigner?{brokerSigner}:{} )};
}
function confirmedDelivery(agreement,review,userId){
 const projected=projectRepresentationSigningReview(review,agreement,userId);
 if(projected.readyForDelivery!==true)throw unavailable();
 const contacts=deliveryContacts(agreement,review.deliveryContacts);
 const emails=projected.recipients.map(row=>row.email.trim().toLowerCase());
 if(new Set(emails).size!==emails.length||projected.recipients.some(row=>!row.name||!/^\S+@\S+\.\S+$/.test(row.email))||contacts.clientEmails.some((email,index)=>email.toLowerCase()!==emails[index]))throw unavailable();
 if(contacts.brokerSigner){const broker=projected.recipients.at(-1);if(broker.id!=='broker'||broker.name!==contacts.brokerSigner.name||broker.email.trim().toLowerCase()!==contacts.brokerSigner.email.toLowerCase())throw unavailable();}
 return {...projected,deliveryContacts:contacts};
}
function deliveryBody(action,agreement,contacts,packetFingerprint){
 return {action,reviewProtocolVersion:1,agreementId:agreement.id,expectedAgreementVersion:agreement.version,...contacts,...(packetFingerprint?{confirmedPacketFingerprint:packetFingerprint}:{})};
}
export async function prepareRepresentationDelivery(client,userId,agreement,contacts,options){
 reviewAgreement(agreement,userId);
 const snapshot=JSON.parse(JSON.stringify(agreement)),selected=deliveryContacts(snapshot,contacts);
 const value=await request(client,userId,'/api/admin-dashboard',deliveryBody('review_native_representation_signing',snapshot,selected),{timeoutMs:90000,...options});
 return confirmedDelivery(snapshot,{...value,deliveryContacts:selected},userId);
}
export async function loadConfirmedRepresentationPdf(client,userId,agreement,review,options){
 const verified=confirmedDelivery(agreement,review,userId);
 return request(client,userId,'/api/admin-dashboard',deliveryBody('preview_native_representation_signing',agreement,verified.deliveryContacts,verified.packetFingerprint),{timeoutMs:90000,...options},async (response,signal)=>{
  for(const [header,expected] of [['X-HomeOfferFlow-Agreement-Id',verified.agreementId],['X-HomeOfferFlow-Agreement-Version',verified.agreementVersion],['X-HomeOfferFlow-Packet-Fingerprint',verified.packetFingerprint]])if(response.headers?.get?.(header)!==expected)throw unavailable();
  return readBoundedPrivatePdf(response,signal,{maxBytes:MAX_REPRESENTATION_PDF_BYTES,error:unavailable});
 });
}
function confirmedDeliveryReceipt(value,verified,recovery=false){
 const s=value?.signwell;
 if(value?.status!=='ok'||s?.ok!==true||s.reviewProtocolVersion!==1||s.agreementId!==verified.agreementId||s.reviewedAgreementVersion!==verified.agreementVersion||s.formCode!==verified.formCode||s.packetFingerprint!==verified.packetFingerprint||s.deliveryConfirmed!==true||!['sent','signed'].includes(s.deliveryState)||typeof s.documentId!=='string'||!s.documentId||!/^[A-Za-z0-9_-]{1,180}$/.test(s.documentId)||s.recipientCount!==verified.recipients.length||typeof s.testMode!=='boolean'||recovery&&(s.recoveryProtocolVersion!==1||s.requestFingerprint!==verified.requestFingerprint||s.documentId!==verified.documentId||s.recovered!==true))throw unavailable();
 return {agreementId:verified.agreementId,documentId:s.documentId,deliveryState:s.deliveryState,recipientCount:s.recipientCount,testMode:s.testMode,confirmed:true,...(recovery?{recovered:true}:{})};
}
export async function sendRepresentationPacket(client,userId,agreement,review,{confirmed=false,...options}={}){
 const verified=confirmedDelivery(agreement,review,userId);
 if(confirmed!==true)throw unavailable();
 const body={...deliveryBody('send_native_representation_for_signature',agreement,verified.deliveryContacts,verified.packetFingerprint),confirmedRecipients:verified.recipients.map(({id,name,email})=>({id,name,email}))};
 try{
  const value=await request(client,userId,'/api/admin-dashboard',body,{timeoutMs:120000,...options});
  return confirmedDeliveryReceipt(value,verified);
 }catch(cause){
  if(['account_changed','session_expired','session_refresh_timeout'].includes(cause?.code))throw Object.assign(cause,{deliveryUnconfirmed:true});
  throw Object.assign(error('Delivery could not be confirmed. Check this saved packet’s signing status before trying again.','representation_delivery_unconfirmed'),{deliveryUnconfirmed:true});
 }
}

export async function checkRepresentationSigningStatus(client,userId,agreementId,options){
 const before=await loadRepresentationDraft(client,userId,agreementId,options);
 if(!before?.documentId)throw unavailable();
 const value=await request(client,userId,'/api/signwell-status',{agreementId},{timeoutMs:90000,...options});
 const states={'Awaiting Buyer Signature':'sent','Viewed':'sent','Partially Signed':'sent','Buyer Signatures Complete':'signed','Declined':'void','Expired':'void','Cancelled':'void','Draft - not sent':'draft'};
 const deliveryState=states[value?.status];
 if(value?.ok!==true||value.agreementId!==agreementId||value.documentId!==before.documentId||!deliveryState)throw unavailable();
 const agreement=await loadRepresentationDraft(client,userId,agreementId,options);
 if(!agreement||agreement.documentId!==before.documentId||agreement.formCode!==before.formCode||(deliveryState==='sent'?!['sent','signed'].includes(agreement.status):agreement.status!==deliveryState))throw unavailable();
 return {agreementId,documentId:before.documentId,deliveryState,agreement};
}

function representationRecoveryBody(action,agreement,review=null){
 return {action,reviewProtocolVersion:1,recoveryProtocolVersion:1,agreementId:agreement.id,expectedAgreementVersion:agreement.version,expectedDocumentId:agreement.documentId,...(review?{expectedRequestFingerprint:review.requestFingerprint,confirmedPacketFingerprint:review.packetFingerprint}:{})};
}
export async function prepareRepresentationRecovery(client,userId,agreement,options){
 reviewAgreement(agreement,userId,true);const snapshot=JSON.parse(JSON.stringify(agreement));
 const value=await request(client,userId,'/api/admin-dashboard',representationRecoveryBody('review_native_representation_recovery',snapshot),{timeoutMs:90000,...options});
 return projectRepresentationRecoveryReview(value,snapshot,userId);
}
export async function loadRepresentationRecoveryPdf(client,userId,agreement,review,options){
 const verified=projectRepresentationRecoveryReview(review,agreement,userId);
 return request(client,userId,'/api/admin-dashboard',representationRecoveryBody('preview_native_representation_recovery',agreement,verified),{timeoutMs:90000,...options},async (response,signal)=>{
  for(const [header,expected] of [['Agreement-Id',verified.agreementId],['Agreement-Version',verified.agreementVersion],['Packet-Fingerprint',verified.packetFingerprint],['Document-Id',verified.documentId],['Request-Fingerprint',verified.requestFingerprint]])if(response.headers?.get?.('X-HomeOfferFlow-'+header)!==expected)throw unavailable();
  return readBoundedPrivatePdf(response,signal,{maxBytes:MAX_REPRESENTATION_PDF_BYTES,error:unavailable});
 });
}
export async function recoverRepresentationPacket(client,userId,agreement,review,{confirmed=false,...options}={}){
 const verified=projectRepresentationRecoveryReview(review,agreement,userId);if(confirmed!==true)throw unavailable();
 const body={...representationRecoveryBody('recover_native_representation_for_signature',agreement,verified),confirmedRecipients:verified.recipients.map(({id,name,email})=>({id,name,email}))};
 try{return confirmedDeliveryReceipt(await request(client,userId,'/api/admin-dashboard',body,{timeoutMs:120000,...options}),verified,true);}
 catch(cause){if(['account_changed','session_expired','session_refresh_timeout'].includes(cause?.code))throw Object.assign(cause,{deliveryUnconfirmed:true});throw Object.assign(error('Recovery could not be confirmed. Check the existing saved request before trying again.','representation_delivery_unconfirmed'),{deliveryUnconfirmed:true});}
}
