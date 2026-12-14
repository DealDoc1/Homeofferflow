// One exact owned queued receipt; current access remains server-owned. Proof
// permits finishing this receipt, including inactivity, after account refresh.
export function createAppleQueueReceiptConfirmation({intentId,environment,receiptTransactionId,confirm,refresh,finish,isCurrent=()=>true}){
 let active=true,attempt,signed,state={phase:'idle',busy:false,message:'',canRecover:false,serverConfirmed:false,queueReceiptVerified:false};
 const listeners=new Set(),current=()=>active&&isCurrent();
 const emit=value=>{state={...state,...value};if(current())for(const listener of listeners){try{listener({...state});}catch{/* No view authority over verification. */}}};
 return {getSnapshot:()=>({...state}),subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  accept(value){
   if(!current()||typeof value!=='string'||value.length>32768||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value))return Promise.resolve(false);
   if(attempt)return value===signed?attempt:Promise.resolve(false);signed=value;
   attempt=Promise.resolve().then(async()=>{
    if(!current())return false;emit({phase:'confirming',busy:true,message:'Verifying your saved App Store receipt…'});
    try{
     if(!current())return false;const proof=await confirm(value,{isCurrent:current});if(!current())return false;
     if(proof?.nativeAppleQueueConfirmationVersion!==1||proof.intentId!==intentId||proof.environment!==environment||proof.purchaseStarted!==false
      ||proof.finishAllowed!==true||typeof receiptTransactionId!=='string'||!/^[1-9][0-9]{0,39}$/.test(receiptTransactionId)||proof.receiptTransactionId!==receiptTransactionId
      ||!['active','grace_period','expired','billing_retry','revoked','superseded'].includes(proof.state)
      ||!Number.isFinite(Date.parse(proof.verifiedAt))||Date.parse(proof.verifiedAt)<Date.now()-120000||Date.parse(proof.verifiedAt)>Date.now()+5000)throw Error();
     emit({phase:'finalizing',serverConfirmed:true,queueReceiptVerified:true,currentState:proof.state,message:'Refreshing your account and finishing the verified receipt…'});
     if(!current())return false;await refresh({isCurrent:current});if(!current())return false;
     await finish({isCurrent:current});if(!current())return false;
     emit({phase:'completed',canRecover:false,message:environment==='Sandbox'?'Test receipt verified and finished. Your HomeOfferFlow access is unchanged.'
      :'Saved App Store receipt verified and finished. Your account has been refreshed.'});return true;
    }catch(error){
     if(current())emit({phase:state.serverConfirmed?'confirmed_unfinished':'recovery_required',canRecover:true,verificationLimited:error?.code==='apple_queue_limited',message:state.serverConfirmed
      ?'Saved receipt verified. Finalization is still pending. Check again later.'
      :error?.code==='session_expired'?'Sign in again, then check your saved App Store receipt.'
      :error?.code==='apple_queue_limited'?'Verification is temporarily limited. Wait before checking again.'
      :'The saved App Store receipt could not be verified. No new purchase was started.'});return false;
    }finally{if(current())emit({busy:false});}
   });return attempt;
  },dispose(){active=false;signed=undefined;listeners.clear();}
 };
}
