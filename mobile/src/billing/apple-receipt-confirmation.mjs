// One immutable StoreKit receipt. Server verification precedes account refresh
// and finishing that exact transaction. Never retry a lost confirmation/finish.
export function createAppleReceiptConfirmation({intentId,environment,receiptTransactionId,confirm,refresh,finish,isCurrent=()=>true}){
 let active=true,attempt,signed,state={phase:'idle',busy:false,message:'',canRecover:false,serverConfirmed:false};
 const listeners=new Set(),current=()=>active&&isCurrent();
 const emit=value=>{state={...state,...value};if(current())for(const listener of listeners){try{listener({...state});}catch{/* A view cannot alter receipt processing. */}}};
 return {
  getSnapshot:()=>({...state}),subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  accept(value){
   if(!current()||typeof value!=='string'||value.length>32768||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value))return Promise.resolve(false);
   if(attempt)return value===signed?attempt:Promise.resolve(false);
   signed=value;
   attempt=Promise.resolve().then(async()=>{
    if(!current())return false;
    emit({phase:'confirming',busy:true,message:'Confirming your purchase…'});
    try{
     if(!current())return false;
     const result=await confirm(value,{isCurrent:current});if(!current())return false;
     if(result?.intentId!==intentId||result.environment!==environment||result.purchaseStarted!==false
      ||result.confirmationState!=='completed'||!['active','grace_period'].includes(result.state)
      ||!Number.isFinite(Date.parse(result.verifiedAt))||Date.parse(result.verifiedAt)<Date.now()-240000||Date.parse(result.verifiedAt)>Date.now()+5000)throw Error();
     emit({phase:'finalizing',serverConfirmed:true,message:'Finalizing your purchase…'});
     if(!current())return false;
     await refresh({isCurrent:current});if(!current())return false;
     // Older servers can confirm access without this additive reference. Keep
     // their account result but do not finish an uncorrelated StoreKit item.
     if(typeof receiptTransactionId!=='string'||!/^[1-9][0-9]{0,39}$/.test(receiptTransactionId)
      ||result.receiptTransactionId!==receiptTransactionId)throw Error();
     await finish({isCurrent:current});if(!current())return false;
     emit({phase:'completed',canRecover:false,message:environment==='Sandbox'
      ?'Test purchase checked. Your HomeOfferFlow access is unchanged.':'Purchase confirmed. Your account has been refreshed.'});
     return true;
    }catch(error){
     if(current())emit({phase:state.serverConfirmed?'confirmed_unfinished':'recovery_required',canRecover:true,
      message:state.serverConfirmed?'Purchase confirmed. Check your saved subscription before continuing.'
       :error?.code==='session_expired'?'Sign in again, then check your saved subscription before trying again.'
       :'Your purchase could not be confirmed. Check your saved subscription before trying again.'});
     return false;
    }finally{if(current())emit({busy:false});}
   });
   return attempt;
  },
  dispose(){active=false;signed=undefined;listeners.clear();}
 };
}
