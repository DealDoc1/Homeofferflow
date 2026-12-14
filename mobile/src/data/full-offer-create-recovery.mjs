// Only the pending create UUID is stored here. Interview answers stay out of
// secure-session storage; confirmed offers remain in the existing owned API.
import { accountChangedError } from '../auth/session-recovery-fetch.mjs';
// Reuse the same secure-storage adapter across account/session contexts.
// Unmounted contexts can still have noncancellable storage work in flight.
const storageLanes=new WeakMap();
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STORAGE='The save request could not be stored securely. No new draft was started. Try again.';
const UNCERTAIN='The draft save could not be confirmed. Keep your entries and retry to recover the same draft.';
const error=(message,code)=>Object.assign(new Error(message),{code});

export function createFullOfferCreateRecovery({storage,createRequestId,saveOffer,loadOffer,timeoutMs=30_000}){
  if(!storage?.getItem||!storage?.setItem||!storage?.removeItem||typeof createRequestId!=='function'||typeof saveOffer!=='function'||typeof loadOffer!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('Complete draft recovery adapters are required.');
  // One coordinator belongs to one logical create context. Reuse its receipt
  // for versioned edits; instantiate another context only for an explicit new offer.
  if(!storageLanes.has(storage))storageLanes.set(storage,new Map());
  const pending=storageLanes.get(storage),confirmed=new Set();
  function operate(userId,isCurrent,task){
    if(!UUID.test(userId||''))return Promise.reject(error('Sign in again before saving.','session_expired'));
    // Reject a second command rather than silently binding it to different
    // interview answers or another screen epoch's in-flight operation.
    if(pending.has(userId))return Promise.reject(error('A draft request is already in progress. Wait for its result.','draft_request_pending'));
    let timer,active=true;
    const check=()=>{if(!active)throw error(UNCERTAIN,'draft_save_unconfirmed');if(!isCurrent())throw accountChangedError();};
    const key=`hof.offer-create.${userId}`;
    const read=async()=>{
      check();let value;
      try{value=await storage.getItem(key);}catch{throw error(STORAGE,'draft_recovery_storage');}check();
      if(value===null||value===undefined)return null;
      if(typeof value!=='string'||!UUID.test(value))throw error(STORAGE,'draft_recovery_storage');
      return value;
    };
    const work=Promise.resolve().then(()=>task({key,check,read}));
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{active=false;reject(error(UNCERTAIN,'draft_save_unconfirmed'));},timeoutMs);});
    const result=Promise.race([work,deadline]).finally(()=>{active=false;clearTimeout(timer);});
    pending.set(userId,result);
    // A timed-out storage write cannot be cancelled. Keep this lane occupied
    // until it settles so it cannot overwrite a later create key.
    work.finally(()=>{if(pending.get(userId)===result)pending.delete(userId);}).catch(()=>{});
    return result;
  }
  return {
    save({userId,data,isCurrent=()=>true}){
      if(confirmed.has(userId))return Promise.reject(error('This draft is already saved. Continue editing its saved version.','draft_already_saved'));
      // Capture the actual save attempt before async storage; callers can keep
      // typing without changing the terms belonging to this request.
      let captured;try{captured=JSON.parse(JSON.stringify(data));}catch{return Promise.reject(error('Check this draft before saving.','invalid_draft'));}
      return operate(userId,isCurrent,async({key,check,read})=>{
        let requestId=await read();
        if(!requestId){
          requestId=createRequestId();if(!UUID.test(requestId||''))throw error(STORAGE,'draft_recovery_storage');
          check();try{await storage.setItem(key,requestId);}catch{throw error(STORAGE,'draft_recovery_storage');}check();
          // Require readback before any server create, including when an adapter
          // falsely resolves a failed write. Never replace an ambiguous key.
          if(await read()!==requestId)throw error(STORAGE,'draft_recovery_storage');
        }
        check();const saved=await saveOffer(userId,{data:captured,clientRequestId:requestId},{isCurrent:()=>{check();return true;}});check();
        if(saved?.id!==requestId||typeof saved.last_updated!=='string'||!saved.last_updated)throw error(UNCERTAIN,'draft_save_unconfirmed');
        // Failure leaves a recoverable UUID. A new app instance must recover
        // and present that owned offer before starting another create.
        confirmed.add(userId);
        let cleanupPending=false;
        try{await storage.removeItem(key);}catch{cleanupPending=true;}check();
        return {...saved,cleanupPending};
      });
    },
    recover({userId,isCurrent=()=>true}){
      return operate(userId,isCurrent,async({check,read})=>{
        const requestId=await read();if(!requestId)return {kind:'none'};
        check();let offer;
        try{offer=await loadOffer(userId,requestId,{isCurrent:()=>{check();return true;}});}
        catch(cause){check();if(cause?.code==='offer_unavailable')return {kind:'not_found',requestId};throw cause;}
        check();if(offer?.id!==requestId||offer.sourceId!==requestId)throw error(UNCERTAIN,'draft_save_unconfirmed');
        return {kind:'saved_offer',requestId,offer};
      });
    },
    // Called only after the recovered offer is visibly opened in its own
    // account-keyed edit context. It never discards a pending/uncertain create.
    acknowledge({userId,requestId,isCurrent=()=>true}){
      return operate(userId,isCurrent,async({key,check,read})=>{
        if(!UUID.test(requestId||'')||await read()!==requestId)throw error(UNCERTAIN,'draft_save_unconfirmed');
        check();const offer=await loadOffer(userId,requestId,{isCurrent:()=>{check();return true;}});check();
        if(offer?.id!==requestId||offer.sourceId!==requestId)throw error(UNCERTAIN,'draft_save_unconfirmed');
        await storage.removeItem(key);check();confirmed.add(userId);return {id:requestId};
      });
    }
  };
}
