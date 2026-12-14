import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,fetchWithSessionRecovery} from '../auth/session-recovery-fetch.mjs';
export const SUPPORT_TYPES=Object.freeze(['bug','pdf_field','signwell','missing_addendum','billing','brokerage_access','crm_data','ai_review','suggestion','other']);
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,valid=v=>typeof v==='string'&&UUID.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
const error=(code,message)=>Object.assign(Error(message),{code});
const unavailable=()=>error('feedback_unconfirmed','Your support request could not be confirmed. Check the same request before trying again.');
const versionError=()=>error('feedback_server_version','Support requests are not available in this app version yet. Nothing new was submitted.');
export function supportRecordId(userId,requestId,uuidV5){
 if(!valid(userId)||!valid(requestId)||typeof uuidV5!=='function')throw unavailable();
 const id=uuidV5(`homeofferflow:native-feedback:v1:${userId.toLowerCase()}:${requestId.toLowerCase()}`,'6ba7b811-9dad-11d1-80b4-00c04fd430c8');if(!valid(id))throw unavailable();return id;
}
export function buildSupportSubmission(input){
 if(!plain(input)||Object.keys(input).some(k=>!['requestId','issueType','message','anonymized','calibrationScenario'].includes(k))||!valid(input.requestId)||!SUPPORT_TYPES.includes(input.issueType)||typeof input.message!=='string')throw error('feedback_validation','Choose a support topic and enter a message.');
 const message=input.message.trim();if(!message||Array.from(message).length>4000)throw error('feedback_validation','Enter a message of no more than 4,000 characters.');
 if(input.issueType==='ai_review'&&(input.anonymized!==true||typeof input.calibrationScenario!=='string'||!/^AI-CAL-0[1-5]$/.test(input.calibrationScenario)))throw error('feedback_validation','Use anonymized calibration notes and choose a documented scenario.');
 const body={action:'submit_native_feedback',nativeFeedbackVersion:1,requestId:input.requestId.toLowerCase(),issueType:input.issueType,nativeMessage:message,...(input.issueType==='ai_review'?{anonymized:true,calibrationScenario:input.calibrationScenario}:{})};
 if(new TextEncoder().encode(JSON.stringify(body)).length>12000)throw error('feedback_validation','Shorten this support message before submitting.');return body;
}
async function request(client,userId,body,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=20000}={}){
 if(!valid(userId)||!client?.auth?.getSession||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw unavailable();
 const serialized=JSON.stringify(body),controller=new AbortController();let timer;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted)throw unavailable();};
 try{return await Promise.race([(async()=>{
  check();const result=await client.auth.getSession();check();const session=result?.data?.session;
  if(result?.error||!session?.access_token||session.user?.id!==userId)throw accountChangedError();
  const response=await fetchWithSessionRecovery({fetchImpl:(...args)=>{check();return fetchImpl(...args);},url:HOME_OFFER_FLOW_ORIGIN+'/api/submit-feedback',request:{method: 'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:serialized,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'},accessToken:session.access_token,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt:Date.now()+timeoutMs});
  check();if(!(response.headers.get('Content-Type')||'').includes('application/json'))throw unavailable();const raw=await response.text();check();if(raw.length>48000)throw unavailable();const value=JSON.parse(raw);if(!plain(value))throw unavailable();return{status:response.status,value};
 })(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(unavailable());},timeoutMs);})]);}
 catch(e){if(['account_changed','session_expired','session_refresh_timeout'].includes(e?.code))throw e;throw unavailable();}finally{clearTimeout(timer);controller.abort();}
}
export async function loadSupportCatalog(client,userId,options){
 const{status,value}=await request(client,userId,{action:'native_feedback_catalog',nativeFeedbackVersion:1},options);
 if(status!==200||value.nativeFeedbackVersion!==1)throw versionError();
 if(!Array.isArray(value.issueTypes)||value.issueTypes.length!==SUPPORT_TYPES.length||new Set(value.issueTypes.map(r=>r?.id)).size!==SUPPORT_TYPES.length||value.issueTypes.some(r=>!SUPPORT_TYPES.includes(r?.id)||typeof r.label!=='string'||!r.label.trim()||r.label.length>100)||value.maxMessageLength!==4000||value.maxBodyBytes!==12000||!Array.isArray(value.calibrationScenarios)||value.calibrationScenarios.length!==5||new Set(value.calibrationScenarios).size!==5||value.calibrationScenarios.some(id=>!/^AI-CAL-0[1-5]$/.test(id)))throw versionError();
 return{issueTypes:value.issueTypes.map(r=>({id:r.id,label:r.label})),maxMessageLength:4000,maxBodyBytes:12000,calibrationScenarios:[...value.calibrationScenarios]};
}
function projectReceipt(value,userId,requestId,uuidV5){
 if(value.nativeFeedbackVersion!==1||value.requestId!==requestId.toLowerCase())throw unavailable();const row=value.receipt;if(row===null)return null;
 if(!plain(row)||row.id!==supportRecordId(userId,requestId,uuidV5)||row.userId!==userId||!SUPPORT_TYPES.includes(row.issueType)||typeof row.createdAt!=='string'||row.createdAt.length>100||!/(Z|[+-]\d\d:\d\d)$/.test(row.createdAt)||!Number.isFinite(Date.parse(row.createdAt)))throw unavailable();
 return{id:row.id,userId,issueType:row.issueType,createdAt:row.createdAt};
}
export async function loadSupportReceipt(client,userId,requestId,{uuidV5,...options}={}){
 supportRecordId(userId,requestId,uuidV5);const{status,value}=await request(client,userId,{action:'native_feedback_status',nativeFeedbackVersion:1,requestId:requestId.toLowerCase()},options);if(status!==200)throw unavailable();return projectReceipt(value,userId,requestId,uuidV5);
}
export async function submitSupportRequest(client,userId,input,{uuidV5,...options}={}){
 const body=buildSupportSubmission(input);supportRecordId(userId,body.requestId,uuidV5);await loadSupportCatalog(client,userId,options);
 const{status,value}=await request(client,userId,body,options);
 if(status===403)throw error('feedback_profile_required','An active agent or brokerage administrator profile is required for calibration feedback.');
 if(status===409)throw error('feedback_request_conflict','This reference already has a saved support request. Check its receipt before starting another.');
 if(status===400||status===413)throw error('feedback_validation','Review the support topic and message before submitting.');
 if(![200,201].includes(status))throw unavailable();const receipt=projectReceipt(value,userId,body.requestId,uuidV5);if(!receipt||receipt.issueType!==body.issueType)throw unavailable();return receipt;
}
