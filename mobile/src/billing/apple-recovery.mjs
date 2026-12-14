const unavailable='Saved Apple subscription checks are not available yet. No new purchase was started.';
const failed='Your saved subscription could not be checked. No new purchase was started.';
export function createAppleRecovery({loadOptions,recover,recoverPending,isCurrent=()=>true}){
 let active=true,epoch=0,pending=false,state={busy:false,message:'',pendingAvailable:false,pendingBusy:false,queueAvailable:false};const listeners=new Set();
 const current=()=>active&&isCurrent();
 const supportsPending=options=>options?.applePendingRecoveryVersion===1&&options.applePendingRecoveryAvailable===true
  &&options.appleRecoveryAvailable===true&&['checkout_pending','billing_recovery_required'].includes(options.decision)&&typeof recoverPending==='function';
 const supportsQueue=options=>options?.appleQueueRecoveryAvailable===true&&options.appleQueueContextVersion===2&&options.appleQueueConfirmationVersion===1
  &&options.appleRecoveryAvailable===true&&typeof recoverPending==='function';
 const emit=next=>{state={...state,...next};if(current())for(const listener of listeners){try{listener({...state});}catch{/* A view cannot alter recovery. */}}};
 return {
  getSnapshot:()=>({...state}),isCurrent:current,
  subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  async check(){
   if(!current()||pending)return false;
   pending=true;const attempt=++epoch,owned=()=>current()&&epoch===attempt;
   emit({busy:true,pendingBusy:false,message:''});
   try{
    const options=await loadOptions({isCurrent:owned});if(!owned())return false;
    const pendingAvailable=supportsPending(options);emit({pendingAvailable,queueAvailable:false});
    if(options?.appleRecoveryAvailable!==true){emit({message:unavailable});return false;}
    if(pendingAvailable&&options.decision==='checkout_pending'){
     emit({message:'A purchase is still being checked. Recover its App Store transaction below. No new purchase will be started.'});return false;
    }
    const result=await recover({isCurrent:owned});if(!owned())return false;
    if(!['Sandbox','Production'].includes(result?.environment)||result.purchaseStarted!==false
      ||!['active','grace_period','expired','billing_retry','revoked','superseded'].includes(result.state)
      ||!(result.subscription===null||typeof result.subscription==='object'&&typeof result.subscription.status==='string'))throw Error();
    const access=['active','trialing','free_admin'].includes(result.subscription?.status);
    emit({pendingAvailable:supportsQueue(options),queueAvailable:supportsQueue(options),message:result.environment==='Sandbox'?'Test subscription checked. Your HomeOfferFlow access is unchanged.':
     access?'Current HomeOfferFlow access confirmed. No new purchase was started.':'Saved subscription checked. No active access was confirmed. No new purchase was started.'});
    return true;
   }catch(error){
    if(owned())emit({message:['native_purchase_eligibility_server_version','apple_recovery_server_version'].includes(error?.code)?unavailable:
     error?.code==='session_expired'?'Sign in again before checking your saved subscription.':
     error?.code==='apple_recovery_limited'?'Purchase verification is already running or temporarily limited. Wait before checking again.':
     error?.code==='apple_recovery_unmatched'?'Your saved purchase could not be matched. No new purchase was started.':failed});
    return false;
   }finally{if(owned()){pending=false;emit({busy:false});}}
  },
  async checkPending(){
   if(!current()||pending||!state.pendingAvailable)return false;
   pending=true;const attempt=++epoch,owned=()=>current()&&epoch===attempt;
   emit({busy:true,pendingBusy:true,message:'Checking your interrupted purchase…'});
   try{
    const options=await loadOptions({isCurrent:owned});if(!owned())return false;
    if(!supportsPending(options)&&!supportsQueue(options)){emit({pendingAvailable:false,message:'An interrupted App Store purchase is not available to recover. No new purchase was started.'});return false;}
    const result=await recoverPending({isCurrent:owned,capabilities:options,onProgress:value=>{
     if(!owned())return;
     if(value?.restartRequired===true){emit({message:(value.serverConfirmed===true?(value.queueReceiptVerified?'Saved receipt verified. ':'Purchase confirmed. '):'')+'Close and reopen the app before checking App Store again.'});return;}
     const message={loading:'Checking your interrupted purchase…',checking_queue:'Checking unfinished App Store transactions…',confirming:'Verifying your App Store receipt…',finalizing:'Refreshing your account and finishing the verified transaction…'}[value?.phase];
     if(typeof message==='string')emit({message});
    }});if(!owned())return false;
    if(result?.phase==='completed'&&result.serverConfirmed===true){
     const more=Number.isInteger(result.remainingReceipts)&&result.remainingReceipts>0&&result.remainingReceipts<100;
     const receipt=result.queueReceiptVerified===true;
     const message=receipt?(result.message==='Test receipt verified and finished. Your HomeOfferFlow access is unchanged.'?result.message:'Saved App Store receipt verified and finished. Your account has been refreshed.')
      :result.message==='Test purchase checked. Your HomeOfferFlow access is unchanged.'?result.message:'Purchase confirmed. Your account has been refreshed.';
     emit({pendingAvailable:more&&supportsQueue(options),queueAvailable:more&&supportsQueue(options),message:message
      +(more?' More unfinished receipts remain. Check again to verify the next one.':'')
      +(result.restartRequired===true?' Close and reopen the app before checking App Store again.':'')});return true;
    }
    const confirmed=result?.phase==='confirmed_unfinished'&&result.serverConfirmed===true;
    emit({pendingAvailable:!['completed','no_attempt','queue_empty'].includes(result?.phase),queueAvailable:!['no_attempt','queue_empty'].includes(result?.phase)&&supportsQueue(options)&&(state.queueAvailable||result?.queueReceiptVerified===true),message:(confirmed?(result.queueReceiptVerified?'Saved receipt verified. Finalization is still pending. Check again later.':'Purchase confirmed. Finalization is still pending. Check again before another purchase.')
     :result?.verificationLimited===true?'Purchase verification is temporarily limited. Wait before checking again. No new purchase was started.'
     :result?.phase==='pending'?'Your purchase is still pending. No new purchase was started.'
     :result?.phase==='queue_empty'?'No unfinished receipts matched your saved Apple subscription. Your access is unchanged.'
     :result?.phase==='no_attempt'?'No open Apple purchase attempt was found. No new purchase was started.'
     :'Your interrupted purchase could not be confirmed. No new purchase was started.')
     +(result?.restartRequired===true?' Close and reopen the app before checking App Store again.':'')});return false;
   }catch(error){
    if(owned())emit({message:error?.code==='session_expired'?'Sign in again before checking your interrupted purchase.':'Your interrupted purchase could not be confirmed. No new purchase was started.'});return false;
   }finally{if(owned()){pending=false;emit({busy:false,pendingBusy:false});}}
  },
  dispose(){active=false;epoch++;pending=false;state={busy:false,message:'',pendingAvailable:false,pendingBusy:false,queueAvailable:false};listeners.clear();}
 };
}
