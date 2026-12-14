import {readBoundedPrivatePdf} from './bounded-private-pdf.mjs';
import {accountChangedError,fetchWithSessionRecovery,sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNCONFIRMED='Packet preparation could not be confirmed. Your saved offer is still available. Refresh its documents before trying again.';
const failure=(message=UNCONFIRMED,code='packet_preparation_unconfirmed')=>Object.assign(new Error(message),{code});
const SAFE={offer_unavailable:'This offer is no longer available in your account.',offer_draft_conflict:'This offer changed or already has a prepared packet. Reopen its latest saved version.',packet_answers_invalid:'Review the offer answers and selected PDFs before preparing.',packet_allowance_unavailable:'Your current packet allowance is unavailable. Check your plan before preparing.',packet_generation_busy:'This packet is already being prepared. Refresh its documents shortly.',packet_too_large:'The packet request is too large. Reduce the attached PDF sizes.'};
export async function prepareOfferPacket(client,userId,{offerId,expectedLastUpdated,uploadedDisclosureDocs=[],includeIabs=false,expectedIabs=null,expectedSignedDisclosure=null},{fetchImpl=fetch,apiBaseUrl=HOME_OFFER_FLOW_ORIGIN,isCurrent=()=>true,timeoutMs=90_000}={}){
  if(!UUID.test(userId||'')||!client?.auth)throw sessionExpiredError();
  if(!UUID.test(offerId||'')||expectedLastUpdated===undefined||expectedLastUpdated!==null&&(typeof expectedLastUpdated!=='string'||!expectedLastUpdated||expectedLastUpdated.length>128)||!Array.isArray(uploadedDisclosureDocs)||uploadedDisclosureDocs.length>5||typeof includeIabs!=='boolean'||includeIabs&&(!UUID.test(expectedIabs?.id||'')||typeof expectedIabs.updated_at!=='string'||!expectedIabs.updated_at||expectedIabs.updated_at.length>128)||!includeIabs&&expectedIabs!==null)throw failure('Reopen the saved offer and review its documents before preparing.','packet_answers_invalid');
  if(expectedSignedDisclosure!==null&&(!UUID.test(expectedSignedDisclosure?.id||'')||!/^[0-9a-f]{64}$/.test(expectedSignedDisclosure.sha256||'')||Object.keys(expectedSignedDisclosure).some(key=>!['id','sha256'].includes(key))))throw failure('Review the saved signed disclosure before preparing.','packet_answers_invalid');
  const api=new URL(apiBaseUrl);if(api.protocol!=='https:'||api.username||api.password)throw failure();
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('A positive packet preparation timeout is required.');
  const body=JSON.stringify({action:'prepare_offer_packet',offerId,expectedLastUpdated,uploadedDisclosureDocs,includeIabs,expectedIabs,...(expectedSignedDisclosure?{expectedSignedDisclosure}: {})});
  let length=0;for(const char of body){const n=char.codePointAt(0);length+=n<=127?1:n<=2047?2:n<=65535?3:4;}if(length>4*1024*1024)throw failure(SAFE.packet_too_large,'packet_too_large');
  const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer,privateBytes;
  const check=async()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw failure();const result=await client.auth.getSession();if(result.error||!result.data?.session?.access_token)throw sessionExpiredError();if(result.data.session.user?.id!==userId||!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw failure();return result.data.session.access_token;};
  const work=(async()=>{
    const accessToken=await check();
    const response=await fetchWithSessionRecovery({fetchImpl,url:new URL('/api/fill-pdf',api).toString(),request:{method: 'POST',headers:{Accept:'application/pdf','Content-Type':'application/json'},body},accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt});
    if(response.status===401)throw sessionExpiredError();
    if(!response.ok){let value;try{value=await response.json();}catch{}await check();const code=Object.hasOwn(SAFE,value?.code)?value.code:'packet_preparation_unconfirmed';throw failure(SAFE[code]||UNCONFIRMED,code);}
    const header=key=>response.headers.get('X-HomeOfferFlow-'+key),fingerprint=header('Packet-Fingerprint'),version=header('Offer-Version'),pending=header('Pending-Documents')||'';
    if(!/^[0-9a-f]{64}$/.test(fingerprint||'')||String(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='application/pdf'||header('Offer-Id')!==offerId||header('Packet-Usage')!=='recorded'||!version||version.length>128||pending&&!['seller_disclosure'].includes(pending))throw failure();
    const bytes=await readBoundedPrivatePdf(response,controller.signal,{error:failure});privateBytes=bytes;await check();
    return {id:offerId,last_updated:version,packetFingerprint:fingerprint,bytes,packetGenerated:true,usageRecorded:true,pendingDocuments:pending?[pending]:[],signaturesRequested:false};
  })();
  try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();privateBytes?.fill(0);reject(failure());},timeoutMs);})]);}
  catch(error){privateBytes?.fill(0);if(['account_changed','session_expired','session_refresh_timeout',...Object.keys(SAFE),'packet_preparation_unconfirmed'].includes(error?.code))throw error;throw failure();}
  finally{clearTimeout(timer);}
}
