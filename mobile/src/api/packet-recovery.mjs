import {loadFullOfferInterview} from './full-offer-drafts.mjs';
import {loadPacketManifest,downloadPreparedOfferPdf} from './packet-review.mjs';
import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
const failure=()=>Object.assign(new Error('The saved packet could not be confirmed. Check its documents and signing status before preparing or sending again.'),{code:'packet_recovery_unconfirmed'});
// Only reads existing owned state. It never generates, reserves another unit,
// sends invitations or refreshes a provider request as a side effect of opening.
export async function recoverOfferPacket(client,userId,offerId,{timeoutMs=120_000,isCurrent=()=>true,unsignedCopy=false,...options}={}){
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('A positive packet recovery timeout is required.');
 let active=true,timer;const deadline=Date.now()+timeoutMs;
 const guard=()=>{if(!isCurrent())throw accountChangedError();if(!active||Date.now()>=deadline)throw failure();return true;};
 const args=()=>({...options,isCurrent:guard,timeoutMs:Math.max(1,deadline-Date.now())});
 const work=(async()=>{
  guard();const source=await loadFullOfferInterview(client,userId,offerId,{...args(),mode:'inspect'});guard();
  const identity={offerId,expectedLastUpdated:source.version};
  if(source.signatureRequestExists&&!unsignedCopy)return {kind:'signing',...identity};
  if(source.preparationInProgress)return {kind:'pending',...identity};
  if(!source.prepared)return {kind:'draft',...identity};
  if(source.version===null)return {kind:'tracked',...identity};
  const manifest=await loadPacketManifest(client,userId,identity,args());guard();
  if(!manifest.readyForDelivery&&!unsignedCopy)return {kind:'tracked',...identity};
  const bytes=await downloadPreparedOfferPdf(client,userId,{...identity,packetFingerprint:manifest.packetFingerprint},args());guard();
  return {kind:'prepared',...identity,packetFingerprint:manifest.packetFingerprint,bytes,manifest};
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{active=false;reject(failure());},timeoutMs);})]);}
 catch(error){if(['account_changed','session_expired','session_refresh_timeout','offer_unavailable','offer_draft_conflict'].includes(error?.code))throw error;throw failure();}
 finally{active=false;clearTimeout(timer);}
}

// Explicit printable unsigned copy, even while an existing request is signing.
// All source/version/PDF guards remain; no generation or provider send occurs.
export async function downloadUnsignedOfferPacket(client,userId,offerId,options={}){
 const result=await recoverOfferPacket(client,userId,offerId,{...options,unsignedCopy:true});
 if(result.kind!=='prepared')throw Object.assign(new Error('Prepare the saved offer before opening an unsigned copy, or retrieve its original documents.'),{code:'unsigned_offer_unavailable'});
 return result.bytes;
}
