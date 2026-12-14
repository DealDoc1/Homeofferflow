// One owned, already-started intent per model. The store may repeat a callback;
// a pending/failed/lost confirmation must not automatically consume another slot.
const failed='Your purchase could not be confirmed. Check your saved subscription before trying again.';
export function createGoogleReceiptConfirmation({confirm,refresh,isCurrent=()=>true}){
 let active=true,attempt,receiptToken,state={busy:false,phase:'idle',message:'',canRecover:false};const listeners=new Set();
 const current=()=>active&&isCurrent();
 const emit=next=>{state={...state,...next};if(current())for(const listener of listeners)listener({...state});};
 return {
  getSnapshot:()=>({...state}),isCurrent:current,
  subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  accept(purchaseToken){
   if(!current())return Promise.resolve(false);
   if(typeof purchaseToken!=='string'||!/^[A-Za-z0-9._~+=/-]{16,4096}$/.test(purchaseToken))return Promise.resolve(false);
   if(attempt)return purchaseToken===receiptToken?attempt:Promise.resolve(false);
   receiptToken=purchaseToken;
   // Defer work one microtask so synchronous duplicate store events share attempt.
   attempt=Promise.resolve().then(async()=>{
    if(!current())return false;
    emit({busy:true,phase:'confirming',message:'Confirming your purchase…',canRecover:false});
    try{
     const result=await confirm(purchaseToken,{isCurrent:current});if(!current())return false;
     if(!['Production','Sandbox'].includes(result?.environment)||result.purchaseStarted!==false
      ||!['completed','pending','recovery_required'].includes(result.confirmationState))throw Error();
     await refresh({isCurrent:current});if(!current())return false;
     const completed=result.confirmationState==='completed';
     emit({phase:result.confirmationState,canRecover:!completed,message:result.environment==='Sandbox'
      ?'Test purchase checked. Your HomeOfferFlow access is unchanged.'
      :completed?'Purchase confirmed. Your account has been refreshed.'
      :result.confirmationState==='pending'?'Your purchase is still pending. Check your saved subscription before trying again.'
      :'Your purchase needs another check. Recover your saved subscription before trying again.'});
     return true;
    }catch(error){
     if(current())emit({phase:'recovery_required',canRecover:true,message:error?.code==='session_expired'
      ?'Sign in again, then check your saved subscription before trying again.'
      :error?.code==='google_confirmation_limited'?'Purchase verification is already running or temporarily limited. Wait before checking again.':failed});
     return false;
    }finally{if(current())emit({busy:false});}
   });
   return attempt;
  },
  dispose(){active=false;receiptToken=undefined;state={busy:false,phase:'idle',message:'',canRecover:false};listeners.clear();}
 };
}
