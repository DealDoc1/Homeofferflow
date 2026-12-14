import {readBoundedPrivatePdf} from './bounded-private-pdf.mjs';
import {accountChangedError,fetchWithSessionRecovery,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {standaloneDraftId} from '../data/standalone-draft-id.mjs';
import {WEB_LISTING_FORMS,WEB_LISTING_RULES} from '../listing/web-listing-questions.generated.mjs';
import {parseCalendarDate} from '../data/calendar-date.mjs';
import {loadRepresentationPdf,MAX_REPRESENTATION_PDF_BYTES} from './representation-drafts.mjs';
export const LISTING_CODES=Object.freeze(['TXR-1101','TXR-1102']);
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const validId=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const text=(value,max)=>typeof value==='string'&&Array.from(value).length<=max;
const failure=(message,code='listing_unconfirmed')=>Object.assign(Error(message),{code,customerSafe:true});
const unavailable=()=>failure('The listing could not be confirmed. Check the existing saved agreement before trying again.');
const bytes=value=>encodeURIComponent(value).replace(/%[A-F\d]{2}/gi,'x').length;
const MAX_BODY_BYTES=128000,MAX_RESPONSE_BYTES=524288;
const keys=Object.fromEntries(LISTING_CODES.map(code=>{const rules=WEB_LISTING_RULES[code];return [code,new Set([...Object.keys(rules.collect({get:()=>null,getAll:()=>[]}).agreementData),...Object.keys(rules.preferenceTextLimits||{}),...Object.keys(rules.preferenceChoices||{}),...(rules.preferenceIntegers||[]),...(rules.preferenceAmounts||[])])];}));

function answerData(formCode,data,{read=false}={}){
 if(!LISTING_CODES.includes(formCode)||!plain(data))throw unavailable();
 const rules=WEB_LISTING_RULES[formCode],result={},limits={...rules.textLimits,...rules.preferenceTextLimits};
 for(const [name,value]of Object.entries(data)){
  if(read&&formCode==='TXR-1101'&&name==='disclosure_draft_id'){if(!validId(value))throw unavailable();result[name]=value;continue;}
  if(!keys[formCode].has(name))throw unavailable();
  if(name==='broker_notice_contacts'){
   if(!plain(value)||Object.keys(value).some(key=>!Object.hasOwn(rules.noticeLimits,key)))throw unavailable();
   result[name]={};for(const [key,entry]of Object.entries(value)){if(!text(entry,rules.noticeLimits[key]))throw unavailable();result[name][key]=entry;}continue;
  }
  if(name==='lead_disclosure'){
   const allowed={knowledge:WEB_LISTING_FORMS[formCode].fields.find(f=>f.name==='lead_knowledge')?.options.map(o=>o.value),records:WEB_LISTING_FORMS[formCode].fields.find(f=>f.name==='lead_records')?.options.map(o=>o.value)};
   if(!plain(value)||Object.keys(value).some(key=>!['knowledge','records','knowledge_details','records_details'].includes(key)))throw unavailable();
   result[name]={};for(const [key,entry]of Object.entries(value)){if(!text(entry,4000)||allowed[key]&&!allowed[key].includes(entry))throw unavailable();result[name][key]=entry;}continue;
  }
  if(name==='include_rental_preferences'){if(typeof value!=='boolean')throw unavailable();result[name]=value;continue;}
  if(name==='addenda'||name==='financing'){
   const allowed=name==='addenda'?rules.documentChoices.map(([code])=>code):WEB_LISTING_FORMS[formCode].fields.find(f=>f.name===name)?.options.map(option=>option.value);
   if(!Array.isArray(value)||!allowed||value.length>allowed.length||value.some(item=>typeof item!=='string'||!allowed.includes(item))||new Set(value).size!==value.length)throw unavailable();result[name]=[...value];continue;
  }
  if(!text(value,limits[name]||4096))throw unavailable();
  const choices=rules.choices[name]?.map(([value])=>value)||rules.preferenceChoices?.[name]&&[...rules.preferenceChoices[name],'unspecified'];
  if(choices&&value&&!choices.includes(value)&&!(name==='internet_display'&&value==='not_applicable'))throw unavailable();
  result[name]=value;
 }
 return result;
}
export function copyListingAnswers(formCode,payload){
 if(!plain(payload)||Object.keys(payload).some(key=>!['clientNames','agreementData'].includes(key))||!Array.isArray(payload.clientNames)||!payload.clientNames.length||payload.clientNames.length>2||payload.clientNames.some(name=>!text(name,300)||!name.trim()))throw unavailable();
 return {clientNames:[...payload.clientNames],agreementData:answerData(formCode,payload.agreementData)};
}
export function listingDraftId(userId,requestId,uuidV5){try{return standaloneDraftId(userId,requestId,uuidV5);}catch{throw unavailable();}}
export function buildListingCreate({formCode,sourceId,sourceRevision,requestId,answers}){
 if(!LISTING_CODES.includes(formCode)||!validId(sourceId)||!validId(requestId)||!text(sourceRevision,100)||!sourceRevision.trim())throw unavailable();
 const body={action:'create_native_listing_draft',nativeListingDraftVersion:1,formCode,formSourceId:sourceId,expectedSourceRevision:sourceRevision,requestId,...copyListingAnswers(formCode,answers)};
 if(bytes(JSON.stringify(body))>MAX_BODY_BYTES)throw failure('The listing entries are too large to prepare. Review long text before trying again.','listing_validation');
 return body;
}
export function projectListingAgreement(row,{userId,agreementId,formCode,sourceId,sourceRevision}={}){
 if(!plain(row)||!validId(userId)||!validId(agreementId)||row.id!==agreementId||row.userId!==userId||!LISTING_CODES.includes(row.formCode)||formCode&&row.formCode!==formCode||!validId(row.sourceId)||sourceId&&row.sourceId!==sourceId||!text(row.sourceRevision,100)||!row.sourceRevision.trim()||sourceRevision!==undefined&&row.sourceRevision!==sourceRevision||!text(row.version,128)||!/^\d{4}-\d\d-\d\dT[0-9:.]+(?:Z|[+-]\d\d:\d\d)$/.test(row.version)||!Number.isFinite(Date.parse(row.version))||!['draft','failed','sent','signed','void'].includes(row.status)||row.documentId!==null&&(typeof row.documentId!=='string'||!/^[-A-Za-z0-9_]{1,180}$/.test(row.documentId))||['sent','signed'].includes(row.status)&&!row.documentId||row.signingStatus!==null&&!text(row.signingStatus,100)||row.creationFingerprint!==null&&(typeof row.creationFingerprint!=='string'||!/^[0-9a-f]{64}$/.test(row.creationFingerprint)))throw unavailable();
 if(!Array.isArray(row.clientNames)||!row.clientNames.length||row.clientNames.length>2||row.clientNames.some(name=>!text(name,300)||!name.trim()))throw unavailable();
 const answers=answerData(row.formCode,row.answers,{read:true});
 if(!text(answers.property_address,400)||!answers.property_address.trim()||!parseCalendarDate(answers.term_start)||!parseCalendarDate(answers.term_end)||!['clients_and_associate','clients_and_broker'].includes(answers.signer_plan))throw unavailable();
 return {id:row.id,userId,formCode:row.formCode,sourceId:row.sourceId,sourceRevision:row.sourceRevision,clientNames:[...row.clientNames],answers,version:row.version,status:row.status,signingStatus:row.signingStatus,documentId:row.documentId,creationFingerprint:row.creationFingerprint,canEdit:row.canEdit===true};
}

async function request(client,userId,path,body,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=20000}={},consume=null){
 if(!client?.auth||!validId(userId))throw sessionExpiredError();
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('A positive listing request timeout is required.');
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer,privateResult;
 const check=async()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw unavailable();const result=await client.auth.getSession();if(!isCurrent())throw accountChangedError();if(result.error||!result.data?.session?.access_token)throw sessionExpiredError();if(result.data.session.user?.id!==userId)throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw unavailable();return result.data.session.access_token;};
 try{return await Promise.race([(async()=>{
  const token=await check(),response=await fetchWithSessionRecovery({fetchImpl,url:HOME_OFFER_FLOW_ORIGIN+path,accessToken:token,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt,request:{method:body?'POST':'GET',credentials:'omit',redirect:'error',headers:{Accept:consume?'application/pdf':'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}});
  if(response.status===401)throw sessionExpiredError();await check();
  if(consume&&response.ok){const value=await consume(response,controller.signal);if(value instanceof Uint8Array)privateResult=value;try{await check();}catch(error){value?.fill?.(0);throw error;}return {status:response.status,value};}
  if(!/json/i.test(response.headers.get('Content-Type')||'')||Number(response.headers.get('Content-Length')||0)>MAX_RESPONSE_BYTES)throw unavailable();
  const raw=await response.text();if(bytes(raw)>MAX_RESPONSE_BYTES)throw unavailable();const value=JSON.parse(raw);await check();if(!plain(value))throw unavailable();return {status:response.status,value};
 })(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();privateResult?.fill(0);reject(unavailable());},timeoutMs);})]);}
 catch(error){privateResult?.fill(0);if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw unavailable();}finally{clearTimeout(timer);}
}
export async function loadListingCatalog(client,userId,options){
 const {status,value}=await request(client,userId,'/api/admin-dashboard?scope=approved_brokerage_sources',null,options);
 if(status!==200)throw unavailable();if(value.nativeListingDraftVersion!==1)throw failure('Listing agreements are not available in this app version yet. Your saved documents are unchanged.','listing_server_version');
 return projectListingSources(value);
}
function projectListingSources(value){
 if(!Array.isArray(value.sources)||value.sources.length>500)throw unavailable();const sources=[],seen=new Set();
 for(const row of value.sources){if(!LISTING_CODES.includes(row?.form_code))continue;if(!validId(row.id)||row.status!=='approved'||row.authorization_attested!==true||!text(row.source_revision,100)||!row.source_revision.trim()||seen.has(row.form_code))throw unavailable();seen.add(row.form_code);sources.push({id:row.id,formCode:row.form_code,revision:row.source_revision});}
 return sources;
}
export async function loadListingDraft(client,userId,agreementId,options){
 if(!validId(agreementId))throw unavailable();const {status,value}=await request(client,userId,'/api/admin-dashboard?'+new URLSearchParams({scope:'native_listing_draft',agreement_id:agreementId}),null,options);
 if(value.nativeListingDraftVersion!==1)throw unavailable();if(status===404&&value.agreement===null)return null;if(status!==200)throw unavailable();return projectListingAgreement(value.agreement,{userId,agreementId});
}
// Both form families use the same existing owned agreement PDF endpoints.
// Form, owner and version are checked around this byte-preserving read by review.
export async function loadListingPdf(client,userId,input,options){
 try{return await loadRepresentationPdf(client,userId,input,options);}
 catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw unavailable();}
}
export async function saveListingDraft(client,userId,input,{uuidV5,...options}={}){
 const body=buildListingCreate(input),expected=listingDraftId(userId,body.requestId,uuidV5),sources=await loadListingCatalog(client,userId,options);
 if(!sources.some(source=>source.formCode===body.formCode&&source.id===body.formSourceId&&source.revision===body.expectedSourceRevision))throw failure('The listing source changed. Refresh the interview before preparing.','listing_source_unavailable');
 const {status,value}=await request(client,userId,'/api/admin-dashboard',body,options);if(value.nativeListingDraftVersion!==1)throw unavailable();
 if(status===400)throw failure('Review the listing entries and selected source before trying again.','listing_validation');
 if(status===409)throw failure('This request already saved an agreement. Check the existing saved document.','listing_conflict');
 if(![200,201].includes(status))throw unavailable();
 const agreement=projectListingAgreement(value.agreement,{userId,agreementId:expected,formCode:body.formCode,sourceId:body.formSourceId,sourceRevision:body.expectedSourceRevision});
 if(!agreement.creationFingerprint)throw unavailable();return agreement;
}
const stable=value=>JSON.stringify(value,(_,item)=>plain(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
export async function updateListingDraft(client,userId,agreement,answers,options){
 const base=projectListingAgreement(agreement,{userId,agreementId:agreement?.id}),snapshot=copyListingAnswers(base.formCode,answers);
 if(!base.canEdit||base.documentId||!['draft','failed'].includes(base.status))throw failure('This listing cannot be edited. Check its existing signing status.','listing_edit_unavailable');
 if(base.answers.disclosure_draft_id)snapshot.agreementData.disclosure_draft_id=base.answers.disclosure_draft_id;
 const body={action:base.formCode==='TXR-1101'?'update_txr_1101_draft':'update_txr_1102_draft',agreementId:base.id,updatedAt:base.version,formCode:base.formCode,formSourceId:base.sourceId,...snapshot};
 if(bytes(JSON.stringify(body))>MAX_BODY_BYTES)throw unavailable();
 const current=await loadListingDraft(client,userId,base.id,options);if(!current?.canEdit||stable(current)!==stable(base))throw failure('This listing changed. Reopen its saved terms before editing.','listing_edit_conflict');
 const catalog=await request(client,userId,'/api/admin-dashboard?scope=approved_brokerage_sources',null,options);
 if(catalog.status!==200||catalog.value.nativeListingEditVersion!==1)throw failure('Editing saved listing terms is not available in this app version yet. Your document is unchanged.','listing_edit_server_version');
 if(!projectListingSources(catalog.value).some(s=>s.id===base.sourceId&&s.formCode===base.formCode&&s.revision===base.sourceRevision))throw failure('The listing source changed. Reopen its current saved document.','listing_source_unavailable');
 const {status,value}=await request(client,userId,'/api/admin-dashboard',body,options),raw=value.agreement;
 if(status!==200||value.status!=='ok'||!plain(raw)||!plain(raw.agreement_data)||raw.agreement_data._hof_signature_delivery)throw unavailable();
 const legal=Object.fromEntries(Object.entries(raw.agreement_data).filter(([key])=>keys[base.formCode].has(key)||base.formCode==='TXR-1101'&&key==='disclosure_draft_id'));
 const written=projectListingAgreement({id:raw.id,userId:raw.agent_user_id,formCode:raw.form_code,sourceId:raw.form_source_id,sourceRevision:raw.source_revision,clientNames:raw.client_names,answers:legal,version:raw.updated_at,status:raw.status,documentId:raw.signwell_document_id||null,signingStatus:raw.signwell_status??null,creationFingerprint:raw.agreement_data._hof_creation_fingerprint_v1??null,canEdit:true},{userId,agreementId:base.id,formCode:base.formCode,sourceId:base.sourceId,sourceRevision:base.sourceRevision});
 if(written.documentId||written.status!=='draft'||written.creationFingerprint!==base.creationFingerprint||Date.parse(written.version)===Date.parse(base.version))throw unavailable();
 const saved=await loadListingDraft(client,userId,base.id,options);
 if(!saved||Date.parse(saved.version)!==Date.parse(written.version)||stable({...saved,version:written.version})!==stable(written))throw unavailable();return saved;
}

const fingerprint=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
const email=value=>text(value,254)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
function reviewableListing(agreement,userId,tracked=false){
 const row=projectListingAgreement(agreement,{userId,agreementId:agreement?.id});
 if(!['draft','failed'].includes(row.status)||(tracked?!row.documentId:Boolean(row.documentId)))throw unavailable();return row;
}
function signingContacts(agreement,contacts){
 if(!plain(contacts)||Object.keys(contacts).some(key=>!['clientEmails','brokerSigner'].includes(key))||!Array.isArray(contacts.clientEmails)||contacts.clientEmails.length!==agreement.clientNames.length||contacts.clientEmails.some(value=>!text(value,254)||!email(value.trim())))throw unavailable();
 const clientEmails=contacts.clientEmails.map(value=>value.trim());if(new Set(clientEmails.map(value=>value.toLowerCase())).size!==clientEmails.length)throw unavailable();
 let brokerSigner;
 if(contacts.brokerSigner!==undefined){const b=contacts.brokerSigner;if(agreement.answers.signer_plan!=='clients_and_broker'||!plain(b)||Object.keys(b).some(key=>!['name','email'].includes(key))||!text(b.name,120)||!b.name.trim()||/[\x00-\x1f]/.test(b.name)||!text(b.email,254)||!email(b.email.trim()))throw unavailable();brokerSigner={name:b.name.trim(),email:b.email.trim()};}
 return {clientEmails,...(brokerSigner?{brokerSigner}:{})};
}
function projectListingReview(value,agreement,userId,tracked=false){
 const row=reviewableListing(agreement,userId,tracked);
 if(!plain(value)||value.nativeListingSigningReviewVersion!==1||value.agreementId!==row.id||value.agreementVersion!==row.version||value.formCode!==row.formCode||value.applySigningOrder!==false||typeof value.readyForDelivery!=='boolean'||!fingerprint(value.packetFingerprint)||!fingerprint(value.reviewFingerprint))throw unavailable();
 const ids=[...row.clientNames.map((_,i)=>String(i+1)),row.answers.signer_plan==='clients_and_associate'?'associate':'broker'];
 if(!Array.isArray(value.recipients)||value.recipients.length!==ids.length)throw unavailable();
 const recipients=value.recipients.map((r,i)=>{
  if(!plain(r)||r.id!==ids[i]||!text(r.name,300)||!text(r.email,254)||!text(r.label,200)||!r.label||typeof r.emailEditable!=='boolean'||r.nameEditable!==undefined&&typeof r.nameEditable!=='boolean'||i<row.clientNames.length&&(r.name!==row.clientNames[i]||r.emailEditable!==!tracked||r.nameEditable===true)||r.id==='associate'&&(!r.name||!email(r.email)||r.emailEditable||r.nameEditable===true))throw unavailable();
  return {id:r.id,name:r.name,email:r.email,label:r.label,emailEditable:r.emailEditable,nameEditable:r.nameEditable===true};
 });
 if(tracked&&(value.nativeListingDeliveryVersion!==1||value.recoveryProtocolVersion!==1||value.documentId!==row.documentId||!fingerprint(value.requestFingerprint)||value.readyForDelivery!==true||recipients.some(r=>r.emailEditable||r.nameEditable)))throw unavailable();
 if(value.readyForDelivery&&(recipients.some(r=>!r.name.trim()||!email(r.email))||new Set(recipients.map(r=>r.email.toLowerCase())).size!==recipients.length))throw unavailable();
 const p=value.packet,allowed=new Set(WEB_LISTING_RULES[row.formCode].documentChoices.map(([code])=>code)),seen=new Set();
 if(!plain(p)||!Number.isInteger(p.pageCount)||p.pageCount<1||p.pageCount>1000||!Array.isArray(p.included)||!p.included.length||p.included.length>33||!Array.isArray(p.pending)||p.pending.length>32||!text(p.otherDocuments,4000)||!Array.isArray(p.remainingActions)||p.remainingActions.length>200||p.remainingActions.some(v=>!text(v,500)||!v.trim()))throw unavailable();
 const included=p.included.map((item,i)=>{
  if(!plain(item)||(i===0?item.code!==row.formCode:!allowed.has(item.code))||seen.has(item.code)||!text(item.label,300)||!item.label||!Number.isInteger(item.startPage)||!Number.isInteger(item.endPage)||item.startPage<1||item.endPage<item.startPage||item.endPage>p.pageCount||typeof item.informationOnly!=='boolean'||item.informationOnly!==(item.code==='A'))throw unavailable();
  seen.add(item.code);return {code:item.code,label:item.label,startPage:item.startPage,endPage:item.endPage,informationOnly:item.informationOnly};
 });
 const pending=p.pending.map(item=>{if(!plain(item)||!allowed.has(item.code)||seen.has(item.code)||!text(item.label,300)||!item.label||item.reason!==undefined&&!text(item.reason,1000))throw unavailable();seen.add(item.code);return {code:item.code,label:item.label,...(item.reason!==undefined?{reason:item.reason}:{})};});
 if(!Array.isArray(row.answers.addenda)||seen.size!==row.answers.addenda.length+1||row.answers.addenda.some(code=>!seen.has(code))||p.otherDocuments!==(row.answers.other_documents||'')||included[0].startPage!==1)throw unavailable();
 let covered=0;for(const item of [...included].sort((a,b)=>a.startPage-b.startPage)){if(item.startPage>covered+1)throw unavailable();covered=Math.max(covered,item.endPage);}if(covered!==p.pageCount)throw unavailable();
 return {nativeListingSigningReviewVersion:1,...(tracked?{nativeListingDeliveryVersion:1,recoveryProtocolVersion:1,documentId:row.documentId,requestFingerprint:value.requestFingerprint}:{}),agreementId:row.id,agreementVersion:row.version,formCode:row.formCode,applySigningOrder:false,readyForDelivery:value.readyForDelivery,packetFingerprint:value.packetFingerprint,reviewFingerprint:value.reviewFingerprint,recipients,packet:{pageCount:p.pageCount,included,pending,otherDocuments:p.otherDocuments,remainingActions:[...p.remainingActions]}};
}
export function projectListingSigningReview(value,agreement,userId){return projectListingReview(value,agreement,userId);}
export function projectListingRecoveryReview(value,agreement,userId){return projectListingReview(value,agreement,userId,true);}
async function listingSigningReview(client,userId,agreement,contacts,options){
 const row=reviewableListing(agreement,userId),selected=contacts===null?null:signingContacts(row,contacts);
 const catalog=await request(client,userId,'/api/admin-dashboard?scope=approved_brokerage_sources',null,options);
 if(catalog.status!==200||catalog.value.nativeListingSigningReviewVersion!==1)throw failure('Listing signature review is not available in this app version yet. Your document is unchanged.','listing_review_server_version');
 const body={action:'review_native_listing_signing',nativeListingSigningReviewVersion:1,agreementId:row.id,expectedAgreementVersion:row.version,...(selected||{})};
 const {status,value}=await request(client,userId,'/api/admin-dashboard',body,{timeoutMs:90000,...options});if(status!==200)throw unavailable();
 const review=projectListingSigningReview(value,row,userId);
 if(review.readyForDelivery!==(selected!==null))throw unavailable();
 if(selected){if(selected.clientEmails.some((email,i)=>email!==review.recipients[i].email)||selected.brokerSigner&&(review.recipients.at(-1).name!==selected.brokerSigner.name||review.recipients.at(-1).email!==selected.brokerSigner.email))throw unavailable();return {...review,deliveryContacts:selected};}
 return review;
}
export function loadListingSigningReview(client,userId,agreement,options){return listingSigningReview(client,userId,agreement,null,options);}
export function prepareListingSigningReview(client,userId,agreement,contacts,options){return listingSigningReview(client,userId,agreement,contacts,options);}
function confirmedListingReview(agreement,prepared,userId){
 const row=reviewableListing(agreement,userId),review=projectListingSigningReview(prepared,row,userId),contacts=signingContacts(row,prepared.deliveryContacts);
 if(!review.readyForDelivery||contacts.clientEmails.some((email,i)=>email!==review.recipients[i].email)||contacts.brokerSigner&&(contacts.brokerSigner.name!==review.recipients.at(-1).name||contacts.brokerSigner.email!==review.recipients.at(-1).email))throw unavailable();
 return {row,review,contacts};
}
export async function loadListingSigningReviewPdf(client,userId,agreement,prepared,options){
 const {row,review,contacts}=confirmedListingReview(agreement,prepared,userId);
 const body={action:'preview_native_listing_signing',nativeListingSigningReviewVersion:1,agreementId:row.id,expectedAgreementVersion:row.version,...contacts,confirmedPacketFingerprint:review.packetFingerprint,confirmedReviewFingerprint:review.reviewFingerprint};
 const result=await request(client,userId,'/api/admin-dashboard',body,{timeoutMs:90000,...options},(response,signal)=>listingReviewPdf(response,signal,[['Agreement-Id',row.id],['Agreement-Version',row.version],['Packet-Fingerprint',review.packetFingerprint],['Review-Fingerprint',review.reviewFingerprint]]));if(result.status!==200)throw unavailable();return result.value;
}
async function listingReviewPdf(response,signal,headers){
 for(const[key,expected]of headers)if(response.headers.get('X-HomeOfferFlow-'+key)!==expected)throw unavailable();
 return readBoundedPrivatePdf(response,signal,{maxBytes:MAX_REPRESENTATION_PDF_BYTES,error:unavailable});
}
function listingDeliveryReceipt(status,value,row,review,recovery=false){
 const s=value.signwell;
 if(status!==200||value.status!=='ok'||!plain(s)||s.ok!==true||s.nativeListingDeliveryVersion!==1||s.nativeListingSigningReviewVersion!==1||s.agreementId!==row.id||s.reviewedAgreementVersion!==row.version||s.formCode!==row.formCode||s.packetFingerprint!==review.packetFingerprint||s.reviewFingerprint!==review.reviewFingerprint||s.deliveryConfirmed!==true||!['sent','signed'].includes(s.deliveryState)||typeof s.documentId!=='string'||!/^[-A-Za-z0-9_]{1,180}$/.test(s.documentId)||s.recipientCount!==review.recipients.length||typeof s.testMode!=='boolean')throw unavailable();
 if(recovery&&(s.recoveryProtocolVersion!==1||s.requestFingerprint!==review.requestFingerprint||s.documentId!==review.documentId||s.recovered!==true))throw unavailable();
 return {agreementId:row.id,documentId:s.documentId,deliveryState:s.deliveryState,recipientCount:s.recipientCount,testMode:s.testMode,confirmed:true,...(recovery?{recovered:true}:{})};
}
export async function sendListingPacket(client,userId,agreement,prepared,{confirmed=false,...options}={}){
 if(confirmed!==true)throw failure('Confirm the reviewed listing and signing contacts before sending.','listing_confirmation_required');
 const {row,review,contacts}=confirmedListingReview(agreement,prepared,userId);
 const body={action:'send_native_listing_for_signature',nativeListingDeliveryVersion:1,nativeListingSigningReviewVersion:1,confirmed:true,agreementId:row.id,expectedAgreementVersion:row.version,...contacts,confirmedPacketFingerprint:review.packetFingerprint,confirmedReviewFingerprint:review.reviewFingerprint,confirmedRecipients:review.recipients.map(({id,name,email})=>({id,name,email}))};
 let attempted=false;
 try{
  const catalog=await request(client,userId,'/api/admin-dashboard?scope=approved_brokerage_sources',null,options);
  if(catalog.status!==200||catalog.value.nativeListingDeliveryVersion!==1)throw failure('Listing signature delivery is not available in this app version yet. Your document is unchanged.','listing_delivery_server_version');
  attempted=true;const {status,value}=await request(client,userId,'/api/admin-dashboard',body,{timeoutMs:120000,...options});
  return listingDeliveryReceipt(status,value,row,review);
 }catch(error){
  if(!attempted)throw error;
  if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw Object.assign(error,{deliveryUnconfirmed:true});
  throw Object.assign(failure('Delivery could not be confirmed. Check this listing’s existing signing status before trying again.','listing_delivery_unconfirmed'),{deliveryUnconfirmed:true});
 }
}
export async function checkListingSigningStatus(client,userId,agreementId,options){
 const before=await loadListingDraft(client,userId,agreementId,options);if(!before?.documentId)throw unavailable();
 const {status,value}=await request(client,userId,'/api/signwell-status',{agreementId},{timeoutMs:90000,...options});
 const states={'Awaiting Buyer Signature':'sent','Viewed':'sent','Partially Signed':'sent','Buyer Signatures Complete':'signed','Declined':'void','Expired':'void','Cancelled':'void','Draft - not sent':'draft'},deliveryState=states[value.status];
 if(status!==200||value.ok!==true||value.agreementId!==agreementId||value.documentId!==before.documentId||!deliveryState)throw unavailable();
 const agreement=await loadListingDraft(client,userId,agreementId,options);
 if(!agreement||agreement.documentId!==before.documentId||agreement.formCode!==before.formCode||(deliveryState==='sent'?!['sent','signed'].includes(agreement.status):agreement.status!==deliveryState))throw unavailable();
 return {agreementId,documentId:before.documentId,deliveryState:agreement.status==='signed'?'signed':deliveryState,agreement};
}
function listingRecoveryBody(action,row,review=null){
 return {action,nativeListingDeliveryVersion:1,nativeListingSigningReviewVersion:1,recoveryProtocolVersion:1,agreementId:row.id,expectedAgreementVersion:row.version,expectedDocumentId:row.documentId,...(review?{expectedRequestFingerprint:review.requestFingerprint,confirmedPacketFingerprint:review.packetFingerprint,confirmedReviewFingerprint:review.reviewFingerprint}:{})};
}
async function listingRecoveryCapability(client,userId,options){
 const {status,value}=await request(client,userId,'/api/admin-dashboard?scope=approved_brokerage_sources',null,options);
 if(status!==200||value.nativeListingRecoveryVersion!==1)throw failure('This listing’s signing recovery is not available in this app version yet. Keep the existing request and check its status.','listing_recovery_server_version');
}
export async function prepareListingRecovery(client,userId,agreement,options){
 const row=reviewableListing(agreement,userId,true);await listingRecoveryCapability(client,userId,options);
 const {status,value}=await request(client,userId,'/api/admin-dashboard',listingRecoveryBody('review_native_listing_recovery',row),{timeoutMs:90000,...options});
 if(status!==200)throw unavailable();return projectListingRecoveryReview(value,row,userId);
}
export async function loadListingRecoveryPdf(client,userId,agreement,prepared,options){
 const row=reviewableListing(agreement,userId,true),review=projectListingRecoveryReview(prepared,row,userId);
 const {status,value}=await request(client,userId,'/api/admin-dashboard',listingRecoveryBody('preview_native_listing_recovery',row,review),{timeoutMs:90000,...options},(response,signal)=>listingReviewPdf(response,signal,[['Agreement-Id',row.id],['Agreement-Version',row.version],['Packet-Fingerprint',review.packetFingerprint],['Review-Fingerprint',review.reviewFingerprint],['Document-Id',row.documentId],['Request-Fingerprint',review.requestFingerprint]]));
 if(status!==200)throw unavailable();return value;
}
export async function recoverListingPacket(client,userId,agreement,prepared,{confirmed=false,...options}={}){
 if(confirmed!==true)throw failure('Confirm recovery of the reviewed existing listing request before sending.','listing_confirmation_required');
 const row=reviewableListing(agreement,userId,true),review=projectListingRecoveryReview(prepared,row,userId);
 const body={...listingRecoveryBody('recover_native_listing_for_signature',row,review),confirmed:true,confirmedRecipients:review.recipients.map(({id,name,email})=>({id,name,email}))};
 let attempted=false;
 try{
  await listingRecoveryCapability(client,userId,options);attempted=true;
  const {status,value}=await request(client,userId,'/api/admin-dashboard',body,{timeoutMs:120000,...options});return listingDeliveryReceipt(status,value,row,review,true);
 }catch(error){
  if(!attempted)throw error;
  if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw Object.assign(error,{deliveryUnconfirmed:true});
  throw Object.assign(failure('Recovery could not be confirmed. Check this existing listing request before trying again.','listing_delivery_unconfirmed'),{deliveryUnconfirmed:true});
 }
}
