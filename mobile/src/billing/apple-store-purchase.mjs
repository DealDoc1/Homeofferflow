import {claimStoreConnection} from './store-connection-lane.mjs';
import {readAppleStoreProducts} from './apple-store-plans.mjs';
import {projectApplePurchaseStart} from '../api/apple-purchase-start.mjs';
import {createAppleReceiptConfirmation} from './apple-receipt-confirmation.mjs';

const failure=(kind='unconfirmed')=>Object.assign(Error(kind==='busy'
 ?'Another store check is running. Wait for it to finish.'
 :kind==='restart'?'Close and reopen the app before checking App Store again.'
 :'Your purchase could not be confirmed. Check your saved subscription before trying again.'),{code:'apple_purchase_'+kind});
const clone=value=>JSON.parse(JSON.stringify(value));

// One deliberate prepare/selection/start lifecycle. No public UI activation.
// Store events carry receipts, not entitlement authority. Finish only after
// the server confirms the exact transaction and the account has been refreshed.
export function createAppleStorePurchaseSession({sdk,userId,loadOptions,start,confirm,refresh,isCurrent=()=>true,
 prepareTimeoutMs=30000,choiceTimeoutMs=120000,purchaseTimeoutMs=90000,confirmationTimeoutMs=190000,finishTimeoutMs=30000,supportsBillingPlans=false}){
 if(!sdk||!['initConnection','fetchProducts','endConnection','requestPurchase','purchaseUpdatedListener','purchaseErrorListener','finishTransaction'].every(key=>typeof sdk[key]==='function')
  ||![loadOptions,start,confirm,refresh,isCurrent].every(value=>typeof value==='function')
  ||typeof userId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(userId)||/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(userId)
  ||typeof supportsBillingPlans!=='boolean'||![[prepareTimeoutMs,30000],[choiceTimeoutMs,120000],[purchaseTimeoutMs,90000],[confirmationTimeoutMs,190000],[finishTimeoutMs,30000]]
   .every(([value,max])=>Number.isFinite(value)&&value>0&&value<=max))throw TypeError('Owned Apple purchase adapters are required.');
 let alive=true,closed=false,lane,connected=false,prepareWork,purchaseWork,closeWork,receiptModel,context;
 let startRequested=false,dispatched=false,receiptSeen=false,choiceDeadline,completePurchase,completePrepare,registrationUncertain=false,selectedChoice;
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
  closed=true;clearTimers();choices.clear();context=undefined;selectedChoice=undefined;receiptModel?.dispose();completePurchase?.(false);completePrepare?.(false);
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
    lane?.poison();emit({restartRequired:true,message:state.message+' Close and reopen the app before using App Store again.'});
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
  if(purchase?.store!=='apple'||purchase.storeId!=='apple'||purchase.productId!==context.productId
   ||purchase.appAccountToken!=null&&(typeof purchase.appAccountToken!=='string'||purchase.appAccountToken.toLowerCase()!==context.appAccountToken)
   ||purchase.appBundleIdIOS!=null&&purchase.appBundleIdIOS!=='com.homeofferflow.agent'
   ||purchase.environmentIOS!=null&&purchase.environmentIOS!==context.environment
   ||purchase.currentPlanId!=null&&purchase.currentPlanId!==context.productId)return;
  if(purchase.purchaseState==='pending'){
   finish('pending','Your purchase is pending. Check your saved subscription before trying again.',true);return;
  }
  const term=selectedChoice.billingPlanType;
  if(purchase.purchaseState!=='purchased'||purchase.quantity!==1||purchase.quantityIOS!=null&&purchase.quantityIOS!==1
   ||typeof purchase.transactionId!=='string'||!/^[1-9][0-9]{0,39}$/.test(purchase.transactionId)||purchase.id!==purchase.transactionId
   ||purchase.revocationDateIOS!=null||purchase.isUpgradedIOS===true||purchase.advancedCommerceInfoIOS!=null
   ||purchase.bundleOriginalTransactionIdIOS!=null||purchase.bundleProductIdIOS!=null
   ||!Number.isFinite(purchase.transactionDate)||purchase.transactionDate<Date.parse(context.createdAt)-5000||purchase.transactionDate>Date.now()+5000
   ||term&&purchase.billingPlanTypeIOS!==term
   ||!term&&purchase.billingPlanTypeIOS!=null&&purchase.billingPlanTypeIOS!=='unknown'
     &&!(selectedChoice.plan.billing==='annual'&&purchase.billingPlanTypeIOS==='up-front')
   ||purchase.currencyCodeIOS!=null&&purchase.currencyCodeIOS!==selectedChoice.currency
   ||term&&purchase.commitmentInfoIOS?.commitmentPrice!=null&&purchase.commitmentInfoIOS.commitmentPrice!==selectedChoice.commitmentPrice){uncertain();return;}
  receiptSeen=true;clearTimers();schedule(uncertain,confirmationTimeoutMs);
  const owned=context;
  // Copy required SDK finish data now; a later event cannot retarget this item.
  const receipt=Object.freeze({id:purchase.transactionId,transactionId:purchase.transactionId,productId:purchase.productId,
   store:'apple',storeId:'apple',purchaseState:'purchased',quantity:1,isAutoRenewing:purchase.isAutoRenewing===true,
   transactionDate:purchase.transactionDate,appAccountToken:owned.appAccountToken});
  const supplied=typeof purchase.purchaseToken==='string'?purchase.purchaseToken:undefined;
  void Promise.resolve().then(async()=>{
   try{
    check();
    // This pinned SDK queries JWS by SKU, not transaction ID. Correlate the
    // server-verified receipt ID before any StoreKit finish, including fallback.
    const signed=supplied??(typeof sdk.getTransactionJwsIOS==='function'?await native(()=>sdk.getTransactionJwsIOS(owned.productId)):undefined);
    check();
    receiptModel=createAppleReceiptConfirmation({intentId:owned.intentId,environment:owned.environment,
     receiptTransactionId:receipt.transactionId,isCurrent:current,refresh,
     confirm:(signedTransaction,{isCurrent})=>confirm({intentId:owned.intentId,requestHash:owned.requestHash,signedTransaction,isCurrent}),
     finish:()=>native(()=>sdk.finishTransaction({purchase:receipt,isConsumable:false}))});
    receiptModel.subscribe(value=>{
     if(!current())return;
     if(value.phase==='finalizing'){
      clearTimers();schedule(()=>finish('confirmed_unfinished','Purchase confirmed. Check your saved subscription before continuing.',true),finishTimeoutMs);
     }
     emit(value);
    });
    await receiptModel.accept(signed);if(!current()){if(!closed)void close();return;}
    const result=receiptModel.getSnapshot();
    finish(result.phase==='idle'?'recovery_required':result.phase,result.message||failure().message,result.canRecover||result.phase==='idle');
   }catch{if(current())uncertain();else if(!closed)void close();}
  });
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
   emit({phase:'loading',busy:true,message:'Checking App Store plans…'});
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
     const loaded=await readAppleStoreProducts({sdk,products:options.products,check,native});check();
     const publicChoices=[];
     for(const plan of loaded.plans){
      const configured=options.products.find(row=>row.billing===plan.billing),product=loaded.rows.find(row=>row.id===configured.productId);
      const terms=product.pricingTermsIOS?.length?product.pricingTermsIOS:[null];
      plan.offers.forEach((offer,index)=>{
       const term=terms[index];
       // Price inspection can explain uncertainty; a purchase must have exact
       // intro eligibility and a supported, explicitly reviewed commitment.
       if(offer.note||term&&(!supportsBillingPlans||configured.billing!=='annual'))return;
       const choiceId=plan.billing+':'+index;
       choices.set(choiceId,{plan:{billing:plan.billing,productId:configured.productId},billingPlanType:term?.billingPlanType,
        currency:product.currency,commitmentPrice:term?.commitmentInfo.price,
        group:product.subscriptionGroupIdIOS,eligibility:loaded.eligibility.get(product.subscriptionGroupIdIOS)});
       publicChoices.push({choiceId,billing:plan.billing,...offer});
      });
     }
     if(!publicChoices.length)throw failure();
     clearTimers();choiceDeadline=Date.now()+choiceTimeoutMs;
     schedule(()=>finish('unavailable','Plan prices expired. Check again before purchasing.'),choiceTimeoutMs);
     emit({phase:'ready',busy:false,message:'Review a plan and its renewal terms before continuing.',choices:publicChoices});completePrepare(current());return true;
    }catch(error){
     if(current())finish('unavailable',error?.code==='apple_purchase_restart'||error?.code==='apple_purchase_busy'?error.message:'Plan prices could not be confirmed. Check again later.');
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
   schedule(()=>startRequested?uncertain():finish('unavailable','Plan prices could not be confirmed. Check again later.'),60000);
   void Promise.resolve().then(async()=>{
    try{
     check();
     if(typeof choice.eligibility==='boolean'){
      if(typeof sdk.isEligibleForIntroOfferIOS!=='function'||await native(()=>sdk.isEligibleForIntroOfferIOS(choice.group))!==choice.eligibility)throw failure();
      check();
     }
     if(Date.now()>=choiceDeadline)throw failure();
     startRequested=true;const value=await start({plan:choice.plan,confirmed:true,isCurrent:current});check();
     context=projectApplePurchaseStart(value,userId,choice.plan);
     if(context.launchState!=='ready'||Date.now()>=choiceDeadline){uncertain();return;}
     const owned=context;selectedChoice=choice;
     clearTimers();schedule(uncertain,purchaseTimeoutMs);dispatched=true;
     emit({phase:'store',busy:true,message:'Complete or cancel your purchase in the App Store.'});
     await native(()=>sdk.requestPurchase({type:'subs',request:{apple:{sku:owned.productId,quantity:1,
      appAccountToken:owned.appAccountToken,andDangerouslyFinishTransactionAutomatically:false,
      ...(choice.billingPlanType?{billingPlanType:choice.billingPlanType}:{})}}}));
    }catch(error){if(current()&&!receiptSeen)storeError(error);else if(!closed&&!isCurrent())void close();}
   });
   return purchaseWork;
  },
  dispose(){alive=false;listeners.clear();completePurchase?.(false);return close();}
 };
 return api;
}
