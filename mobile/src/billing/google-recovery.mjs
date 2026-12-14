const unavailable='Saved Google Play subscription checks are not available yet. No new purchase was started.';
const failed='Your saved subscription could not be checked. No new purchase was started.';
export function createGoogleRecovery({loadOptions,recover,isCurrent=()=>true}){
 let active=true,epoch=0,pending=false,state={busy:false,message:''};const listeners=new Set();
 const current=()=>active&&isCurrent();
 const emit=next=>{state={...state,...next};if(current())for(const listener of listeners)listener({...state});};
 return {
  getSnapshot:()=>({...state}),isCurrent:current,
  subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  async check(){
   if(!current()||pending)return false;
   pending=true;const attempt=++epoch,owned=()=>current()&&epoch===attempt;
   emit({busy:true,message:''});
   try{
    const options=await loadOptions({isCurrent:owned});if(!owned())return false;
    if(options?.googleRecoveryAvailable!==true){emit({message:unavailable});return false;}
    const result=await recover({isCurrent:owned});if(!owned())return false;
    if(!['Sandbox','Production'].includes(result?.environment)||result.purchaseStarted!==false
      ||!['pending','active','paused','grace_period','on_hold','canceled','expired','pending_canceled'].includes(result.state)
      ||!(result.subscription===null||typeof result.subscription==='object'&&typeof result.subscription.status==='string'))throw Error();
    const access=['active','trialing','free_admin'].includes(result.subscription?.status);
    emit({message:result.environment==='Sandbox'?'Test subscription checked. Your HomeOfferFlow access is unchanged.':
     access?'Current HomeOfferFlow access confirmed. No new purchase was started.':'Saved subscription checked. No active access was confirmed. No new purchase was started.'});
    return true;
   }catch(error){
    if(owned())emit({message:['native_purchase_eligibility_server_version','google_recovery_server_version'].includes(error?.code)?unavailable:
     error?.code==='session_expired'?'Sign in again before checking your saved subscription.':
     error?.code==='google_recovery_limited'?'Purchase verification is already running or temporarily limited. Wait before checking again.':
     error?.code==='google_recovery_unmatched'?'Your saved purchase could not be matched. No new purchase was started.':failed});
    return false;
   }finally{if(owned()){pending=false;emit({busy:false});}}
  },
  dispose(){active=false;epoch++;pending=false;state={busy:false,message:''};listeners.clear();}
 };
}
