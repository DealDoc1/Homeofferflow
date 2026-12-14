import {accountChangedError,fetchWithSessionRecovery,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,PLACE=/^[A-Za-z0-9_-]{1,512}$/;
const unavailable=()=>Object.assign(new Error('Address suggestions are unavailable. You can still enter the complete address.'),{code:'address_lookup_unavailable'});
const invalid=()=>Object.assign(new Error('Enter at least three characters of the address.'),{code:'invalid_address_request'});
async function request(client,userId,body,{fetchImpl=fetch,apiBaseUrl=HOME_OFFER_FLOW_ORIGIN,isCurrent=()=>true,signal,timeoutMs=12_000}={}){
  if(!UUID.test(userId||'')||!client?.auth)throw sessionExpiredError();
  const base=new URL(apiBaseUrl);if(base.protocol!=='https:'||base.username||base.password)throw unavailable();
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('A positive address timeout is required.');
  const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer;
  const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
  const check=async()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw unavailable();const result=await client.auth.getSession();if(result.error||!result.data?.session?.access_token)throw sessionExpiredError();if(result.data.session.user?.id!==userId||!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw unavailable();return result.data.session.access_token;};
  const work=(async()=>{
    const accessToken=await check();
    const response=await fetchWithSessionRecovery({fetchImpl,url:new URL('/api/address-lookup',base).toString(),accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt,request:{method: 'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(body)}});
    if(response.status===401)throw sessionExpiredError();
    if(!response.ok)throw unavailable();
    const value=await response.json();await check();if(value?.ok!==true)throw unavailable();return value;
  })();
  try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(unavailable());},timeoutMs);})]);}
  catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw unavailable();}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export async function getAddressLookupAvailability(client,userId,options){
  const value=await request(client,userId,{operation:'capabilities'},options);if(typeof value.enabled!=='boolean')throw unavailable();return value.enabled;
}
export async function loadAddressSuggestions(client,userId,input,sessionToken,options){
  if(typeof input!=='string'||input.trim().length<3||input.length>250||/[\x00-\x1f\x7f]/.test(input)||!UUID.test(sessionToken||''))throw invalid();
  const value=await request(client,userId,{operation:'suggest',input,sessionToken},options);
  if(!Array.isArray(value.suggestions)||value.suggestions.length>5||value.suggestions.some(item=>!PLACE.test(item?.placeId||'')||typeof item.label!=='string'||!item.label||item.label.length>1200))throw unavailable();
  return value.suggestions.map(({placeId,label})=>({placeId,label}));
}
export async function loadAddressDetails(client,userId,placeId,sessionToken,options){
  if(!PLACE.test(placeId||'')||!UUID.test(sessionToken||''))throw invalid();
  const value=await request(client,userId,{operation:'details',placeId,sessionToken},options);
  if(value.placeId!==placeId||typeof value.formattedAddress!=='string'||!value.formattedAddress||value.formattedAddress.length>1200||!Array.isArray(value.components)||value.components.length>50)throw unavailable();
  const components=value.components.map(part=>{if(typeof part?.long_name!=='string'||part.long_name.length>500||typeof part.short_name!=='string'||part.short_name.length>500||!Array.isArray(part.types)||part.types.length>20||part.types.some(type=>typeof type!=='string'||type.length>100))throw unavailable();return {long_name:part.long_name,short_name:part.short_name,types:[...part.types]};});
  return {placeId,formattedAddress:value.formattedAddress,components};
}
