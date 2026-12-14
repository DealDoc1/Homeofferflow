import {eligible,validatePreview} from '../interview/web-disclosure-rules.generated.mjs';
import {accountChangedError,fetchWithSessionRecovery,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,HASH=/^[0-9a-f]{64}$/;
const failure=()=>Object.assign(new Error('The saved disclosure could not be verified. Refresh it or continue without adding it.'),{code:'saved_disclosure_unconfirmed'});
export function decodeDisclosurePdf(value,maxBytes=5*1024*1024){
 if(typeof value!=='string'||!value||value.length%4||value.length>Math.ceil(maxBytes/3)*4||!/^[A-Za-z0-9+/]*={0,2}$/.test(value))throw failure();
 const padding=value.endsWith('==')?2:value.endsWith('=')?1:0,size=value.length/4*3-padding;
 if(size<5||size>maxBytes)throw failure();const bytes=new Uint8Array(size),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let index=0;
 for(let i=0;i<value.length;i+=4){const n=(alphabet.indexOf(value[i])<<18)|(alphabet.indexOf(value[i+1])<<12)|((alphabet.indexOf(value[i+2])&63)<<6)|(alphabet.indexOf(value[i+3])&63);for(const shift of [16,8,0])if(index<size)bytes[index++]=(n>>shift)&255;}
 if(![37,80,68,70,45].every((b,i)=>bytes[i]===b))throw failure();return bytes;
}
async function request(client,userId,path,body,read,{fetchImpl=fetch,apiBaseUrl=HOME_OFFER_FLOW_ORIGIN,timeoutMs=45_000,isCurrent=()=>true}={}){
 if(!client?.auth||!UUID.test(userId||''))throw sessionExpiredError();const base=new URL(apiBaseUrl);if(base.protocol!=='https:'||base.username||base.password)throw failure();if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('A positive disclosure timeout is required.');
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer;
 const check=async()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw failure();const result=await client.auth.getSession();if(result.error||!result.data?.session?.access_token)throw sessionExpiredError();if(result.data.session.user?.id!==userId||!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw failure();return result.data.session.access_token;};
 const work=(async()=>{const accessToken=await check(),init=body?{method: 'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{method: 'GET',headers:{Accept:'application/json'}};
  const response=await fetchWithSessionRecovery({fetchImpl,url:new URL(path,base).toString(),request:init,accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt});if(response.status===401)throw sessionExpiredError();if(!response.ok)throw failure();const value=read(await response.json());await check();return value;})();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure());},timeoutMs);})]);}catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw failure();}finally{clearTimeout(timer);}
}
const propertyOf=value=>{const result={};for(const key of ['address','city','state','zip']){if(value?.[key]!==undefined&&typeof value[key]!=='string'||String(value?.[key]||'').length>1200)throw failure();result[key]=value?.[key]|| (key==='state'?'TX':'');}if(!result.address.trim())throw failure();return result;};
export function listSavedDisclosures(client,userId,property,options){
 const ownedProperty=propertyOf(property);
 return request(client,userId,'/api/admin-dashboard?scope=seller_disclosure_drafts',null,value=>{
  if(!Array.isArray(value.drafts)||value.drafts.length>100)throw failure();
  return value.drafts.filter(row=>row&&UUID.test(row.id||'')&&eligible(row,ownedProperty)).map(row=>{
   if(typeof row.property_address!=='string'||row.property_address.length>1200||!Array.isArray(row.seller_names)||row.seller_names.length<1||row.seller_names.length>2||row.seller_names.some(name=>typeof name!=='string'||!name.trim()||name.length>500))throw failure();
   return {id:row.id,propertyAddress:row.property_address,sellerNames:[...row.seller_names],kind:row.status==='signed'?'signed':'reviewed'};
  });
 },options);
}
export function previewReviewedDisclosure(client,userId,{offerId,disclosureId},options){
 if(!UUID.test(offerId||'')||!UUID.test(disclosureId||''))return Promise.reject(failure());
 return request(client,userId,'/api/admin-dashboard',{action:'preview_purchase_disclosure_execution',offerId,draftId:disclosureId},value=>{
  validatePreview(value,disclosureId);if(!UUID.test(value.reviewRevision||'')||value.recipients.length>4)throw failure();
  const recipients=value.recipients.map(row=>{if(!['Buyer','Seller'].includes(row.role)||typeof row.name!=='string'||!row.name||row.name.length>500||typeof row.email!=='string'||row.email.length>254||!/^\S+@\S+\.\S+$/.test(row.email))throw failure();return {name:row.name,email:row.email,role:row.role};});
  return {bytes:decodeDisclosurePdf(value.pdfBase64),recipients,selection:{kind:'reviewed',id:disclosureId,revision:value.reviewRevision,fingerprint:value.contentFingerprint}};
 },options);
}
export function previewSignedDisclosure(client,userId,{disclosureId,property},options){
 if(!UUID.test(disclosureId||''))return Promise.reject(failure());
 return request(client,userId,'/api/signwell-status',{action:'prepare_purchase_disclosure',sellerDisclosureId:disclosureId,property:propertyOf(property)},value=>{
  const doc=value?.attachment,receipt=doc?.homeOfferFlowDisclosureReceipt;if(value.ok!==true||doc?.name!==`Seller-disclosure-${disclosureId}.pdf`||doc.type!=='seller_disclosure'||doc.mimeType!=='application/pdf'||receipt?.sourceDisclosureId!==disclosureId||!HASH.test(receipt.sha256||''))throw failure();
  const bytes=decodeDisclosurePdf(doc.base64,2*1024*1024);if(doc.size!==bytes.length)throw failure();
  return {bytes,recipients:[],selection:{kind:'signed',id:disclosureId,sha256:receipt.sha256}};
 },options);
}
