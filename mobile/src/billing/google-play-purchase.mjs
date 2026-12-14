import {claimStoreConnection} from './store-connection-lane.mjs';
import {projectGooglePlayPlans} from './google-play-plans.mjs';
import {projectGooglePurchaseStart} from '../api/google-purchase-start.mjs';
import {createGoogleReceiptConfirmation} from './google-receipt-confirmation.mjs';

const failure=(kind='unconfirmed')=>Object.assign(Error(kind==='busy'
 ?'Another store check is running. Wait for it to finish.'
 :kind==='restart'?'Close and reopen the app before checking Google Play again.'
 :'Your purchase could not be confirmed. Check your saved subscription before trying again.'),{code:'google_purchase_'+kind});
const privateText=value=>typeof value==='string'&&value.length>0&&value.length<=4096&&!/[\x00-\x20\x7f]/.test(value);
const clone=value=>JSON.parse(JSON.stringify(value));

// One deliberate prepare/selection/start lifecycle. No public UI activation.
// Store events carry receipts, not entitlement authority; the server owns ACK.
export function createGooglePlayPurchaseSession({sdk,userId,loadOptions,start,confirm,refresh,isCurrent=()=>true,
 prepareTimeoutMs=30000,choiceTimeoutMs=120000,purchaseTimeoutMs=90000,confirmationTimeoutMs=190000}){
 if(!sdk||!['initConnection','fetchProducts','endConnection','requestPurchase','purchaseUpdatedListener','purchaseErrorListener'].every(key=>typeof sdk[key]==='function')
  ||![loadOptions,start,confirm,refresh,isCurrent].every(value=>typeof value==='function')
  ||typeof userId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(userId)||/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(userId)
  ||![[prepareTimeoutMs,30000],[choiceTimeoutMs,120000],[purchaseTimeoutMs,90000],[confirmationTimeoutMs,190000]]
   .every(([value,max])=>Number.isFinite(value)&&value>0&&value<=max))throw TypeError('Owned Google purchase adapters are required.');
 let alive=true,closed=false,lane,connected=false,prepareWork,purchaseWork,closeWork,receiptModel,context;
 let startRequested=false,dispatched=false,receiptSeen=false,choiceDeadline,completePurchase,completePrepare,registrationUncertain=false;
 let state={phase:'idle',busy:false,message:'',choices:[],canRecover:false,restartRequired:false};
 const listeners=new Set(),subscriptions=[],nativeTasks=[],timers=new Set(),choices=new Map();
 const current=()=>alive&&!closed&&isCurrent();
 const check=()=>{if(!current())throw failure();};
 const snapshot=()=>clone(state);
 const emit=value=>{
  state={...state,...value};
  if(alive&&isCurrent())for(const listener of listeners){try{listener(snapshot());}catch{/* A view cannot change purchase processing. */}}
 };
 const clearTimers=()=>{for(const timer of timers)clearTimeout(timer);timers.clear();};
 const schedule=(fn,ms)=>{if(closed)return;const timer=setTimeout(()=>{timers.delete(timer);fn();},ms);timers.add(timer);return timer;};
 const native=fn=>{const task=Promise.resolve().then(()=>{check();return fn();});nativeTasks.push(task);return task;};
 const close=()=>{
  if(closeWork)return closeWork;
  closed=true;clearTimers();choices.clear();context=undefined;receiptModel?.dispose();completePurchase?.(false);completePrepare?.(false);
  for(const subscription of subscriptions){try{subscription.remove();}catch{registrationUncertain=true;}}
  closeWork=(async()=>{
   // Request dispatch and connection setup are noncancellable. Never release a
   // lane or disconnect another operation while any native call is outstanding.
   await Promise.allSettled(nativeTasks);
   try{
    if(connected&&await sdk.endConnection()!==true)throw failure();
    if(registrationUncertain)throw failure();
    lane?.release();
   }catch{
    lane?.poison();emit({restartRequired:true,message:state.message+' Close and reopen the app before using Google Play again.'});
   }
  })();
  return closeWork;
 };
 const finish=(phase,message,canRecover=false)=>{
  if(closed)return;
  emit({phase,message,canRecover,busy:false,choices:[]});
  completePurchase?.(phase==='completed');void close();
 };
 const uncertain=()=>finish('recovery_required',failure().message,true);
 const storeError=error=>{
  if(!current()||receiptSeen)return;
  // Cancellation is not proof that an already-started server intent is safe to
  // abandon. Keep recovery; do not manufacture a second purchase permission.
  finish(startRequested?'recovery_required':'unavailable',dispatched&&error?.code==='user-cancelled'
   ?'Purchase canceled. Check your saved subscription before trying again.':failure().message,startRequested);
 };
 const updated=purchase=>{
  if(!current()||receiptSeen)return;
  if(!dispatched){finish('recovery_required','Check your saved subscription before starting another purchase.',true);return;}
  // Ignore other store/products/accounts. Incomplete or stale matching events
  // require recovery, never a local success or purchase retry.
  if(purchase?.store!=='google'||purchase.storeId!=='play'||purchase.productId!==context.productId
   ||purchase.obfuscatedAccountIdAndroid!=null&&purchase.obfuscatedAccountIdAndroid!==context.appAccountToken
   ||purchase.packageNameAndroid!=null&&purchase.packageNameAndroid!=='com.homeofferflow.agent'
   ||purchase.currentPlanId!=null&&purchase.currentPlanId!==context.basePlanId)return;
  if(!['purchased','pending'].includes(purchase.purchaseState)||purchase.quantity!==1
   ||purchase.pendingPurchaseUpdateAndroid!=null||purchase.isSuspendedAndroid===true
   ||!Number.isFinite(purchase.transactionDate)||purchase.transactionDate<Date.parse(context.createdAt)-5000
   ||purchase.transactionDate>Date.now()+5000){uncertain();return;}
  const token=purchase.purchaseToken;
  if(typeof token!=='string'||!/^[A-Za-z0-9._~+=/-]{16,4096}$/.test(token)){
   finish(purchase.purchaseState==='pending'?'pending':'recovery_required',purchase.purchaseState==='pending'
    ?'Your purchase is pending. Check your saved subscription before trying again.':failure().message,true);return;
  }
  receiptSeen=true;clearTimers();
  schedule(uncertain,confirmationTimeoutMs);
  void receiptModel.accept(token).then(()=>{
   if(!current())return;
   const result=receiptModel.getSnapshot();finish(result.phase,result.message,result.canRecover);
  },uncertain);
 };
 const register=method=>{
  check();registrationUncertain=true;
  const subscription=method();
  if(!subscription||typeof subscription.remove!=='function')throw failure();
  registrationUncertain=false;
  if(closed){try{subscription.remove();}catch{registrationUncertain=true;}throw failure();}
  subscriptions.push(subscription);
 };
 const api={
  getSnapshot:snapshot,
  subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  prepare(){
   if(prepareWork)return prepareWork;
   if(!current())return Promise.resolve(false);
   prepareWork=new Promise(resolve=>{completePrepare=resolve;});
   emit({phase:'loading',busy:true,message:'Checking Google Play plans…'});
   schedule(()=>finish('unavailable','Plan prices could not be confirmed. Check again later.'),prepareTimeoutMs);
   void Promise.resolve().then(async()=>{
    try{
     check();const options=await loadOptions({isCurrent:current});check();
     if(['has_access','billing_recovery_required','checkout_pending'].includes(options?.decision)){
      finish(options.decision,options.decision==='has_access'?'Your account already has access.'
       :'Check your saved subscription before starting another purchase.',options.decision!=='has_access');return false;
     }
     if(options?.decision!=='eligible'||options.productsConfigured!==true)throw failure();
     lane=claimStoreConnection(sdk,failure);
     register(()=>sdk.purchaseUpdatedListener(updated));register(()=>sdk.purchaseErrorListener(storeError));
     await native(()=>{connected=true;return sdk.initConnection();}).then(value=>{if(value!==true)throw failure();});check();
     const raw=await native(()=>sdk.fetchProducts({skus:[...new Set(options.products.map(row=>row.productId))],type:'subs'}));check();
     const projected=projectGooglePlayPlans(options.products,raw),seen=new Set(),publicChoices=[];
     for(const plan of projected){
      const configured=options.products.find(row=>row.billing===plan.billing);
      const product=raw.find(row=>row.id===configured.productId);
      const offers=product.subscriptionOffers.filter(row=>row.basePlanIdAndroid===configured.basePlanId);
      offers.forEach((offer,index)=>{
       if(!privateText(offer.offerTokenAndroid)||seen.has(offer.offerTokenAndroid))throw failure();
       seen.add(offer.offerTokenAndroid);
       const choiceId=plan.billing+':'+index;
       choices.set(choiceId,{plan:{billing:plan.billing,productId:configured.productId,basePlanId:configured.basePlanId},offerToken:offer.offerTokenAndroid});
       publicChoices.push({choiceId,billing:plan.billing,phases:plan.offers[index].phases});
      });
     }
     clearTimers();choiceDeadline=Date.now()+choiceTimeoutMs;
     schedule(()=>finish('unavailable','Plan prices expired. Check again before purchasing.'),choiceTimeoutMs);
     emit({phase:'ready',busy:false,message:'Review a plan and its renewal terms before continuing.',choices:publicChoices});completePrepare(current());return true;
    }catch(error){
     if(current())finish('unavailable',error?.code==='google_purchase_restart'||error?.code==='google_purchase_busy'?error.message:'Plan prices could not be confirmed. Check again later.');
     else if(!closed)void close();
     return false;
    }finally{completePrepare(false);}
   });
   return prepareWork;
  },
  purchase({choiceId,confirmed=false}={}){
   if(purchaseWork)return purchaseWork;
   const choice=choices.get(choiceId);
   if(!current()||state.phase!=='ready'||!choice||confirmed!==true||Date.now()>=choiceDeadline)return Promise.reject(failure());
   purchaseWork=new Promise(resolve=>{completePurchase=resolve;});
   clearTimers();emit({phase:'starting',busy:true,message:'Preparing your purchase…',choices:[]});
   // Keep start bounded even when an injected adapter fails to settle.
   schedule(uncertain,60000);
   void Promise.resolve().then(async()=>{
    try{
     check();startRequested=true;const value=await start({plan:choice.plan,confirmed:true,isCurrent:current});check();
     context=projectGooglePurchaseStart(value,userId,choice.plan);
     if(context.launchState!=='ready'||Date.now()>=choiceDeadline){uncertain();return;}
     const owned=context;
     receiptModel=createGoogleReceiptConfirmation({isCurrent:current,refresh,
      confirm:async(purchaseToken,{isCurrent})=>{
       const result=await confirm({intentId:owned.intentId,requestHash:owned.requestHash,purchaseToken,isCurrent});
       if(result?.environment!==owned.environment)throw failure();
       return result;
      }});
     receiptModel.subscribe(value=>{if(current())emit({phase:value.phase,message:value.message,busy:value.busy,canRecover:value.canRecover});});
     clearTimers();schedule(uncertain,purchaseTimeoutMs);dispatched=true;
     emit({phase:'store',busy:true,message:'Complete or cancel your purchase in Google Play.'});
     // One exact offer token. Never pass every offer, a replacement receipt or
     // a raw user id. requestPurchase's return value is not a purchase outcome.
     await native(()=>sdk.requestPurchase({type:'subs',request:{google:{skus:[owned.productId],
      obfuscatedAccountId:owned.appAccountToken,
      subscriptionOffers:[{sku:owned.productId,offerToken:choice.offerToken}]}}}));
    }catch(error){if(current()&&!receiptSeen)storeError(error);else if(!closed&&!isCurrent())void close();}
   });
   return purchaseWork;
  },
  dispose(){alive=false;listeners.clear();completePurchase?.(false);return close();}
 };
 return api;
}
