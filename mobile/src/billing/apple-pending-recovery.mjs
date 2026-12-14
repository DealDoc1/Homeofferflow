import {createAppleQueueReceiptConfirmation} from './apple-queue-receipt-confirmation.mjs';
import {claimStoreConnection} from './store-connection-lane.mjs';
import {projectApplePendingPurchase,projectAppleQueueContext} from '../api/apple-pending-purchase.mjs';
import {createAppleReceiptConfirmation} from './apple-receipt-confirmation.mjs';
const failure=kind=>Object.assign(Error(kind==='busy'?'Another store check is running. Wait for it to finish.'
 :kind==='restart'?'Close and reopen the app before checking App Store again.'
 :'Your existing purchase could not be confirmed. No new purchase was started.'),{code:'apple_pending_'+(kind||'unconfirmed')});

// An explicit check of an existing owned open attempt. No purchase request,
// queue clearing, restore/sync, local entitlement or receipt persistence.
export function createApplePendingRecovery({sdk,userId,loadContext,confirm,confirmQueue,refresh,isCurrent=()=>true,contextVersion=1,
 lookupTimeoutMs=contextVersion===2?100000:60000,queueTimeoutMs=30000,confirmationTimeoutMs=190000,finishTimeoutMs=30000}){
 if(!sdk||!['initConnection','endConnection','getPendingTransactionsIOS','finishTransaction'].every(key=>typeof sdk[key]==='function')
  ||![loadContext,confirm,refresh,isCurrent].every(value=>typeof value==='function')
  ||![1,2].includes(contextVersion)||contextVersion===2&&typeof confirmQueue!=='function'
  ||typeof userId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(userId)||/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(userId)
  ||![[lookupTimeoutMs,contextVersion===2?100000:60000],[queueTimeoutMs,30000],[confirmationTimeoutMs,190000],[finishTimeoutMs,30000]]
   .every(([value,max])=>Number.isFinite(value)&&value>0&&value<=max))throw TypeError('Owned Apple recovery adapters are required.');
 let alive=true,closed=false,work,resolveWork,closeWork,lane,connected=false,receiptModel,timer;
 let state={phase:'idle',busy:false,message:'',canRecover:false,serverConfirmed:false,restartRequired:false};
 const listeners=new Set(),nativeTasks=[];
 const current=()=>alive&&!closed&&isCurrent(),check=()=>{if(!current())throw failure();};
 const emit=value=>{state={...state,...value};if(alive&&isCurrent())for(const listener of listeners){try{listener({...state});}catch{/* Views cannot alter verification. */}}};
 const native=fn=>{check();const task=Promise.resolve().then(()=>{check();return fn();});nativeTasks.push(task);return task;};
 const close=()=>{
  if(closeWork)return closeWork;
  closed=true;clearTimeout(timer);receiptModel?.dispose();resolveWork?.(false);
  closeWork=(async()=>{
   // A native query/finalization cannot be cancelled by a JavaScript deadline.
   // Hold its lane until actual settlement, then disconnect once.
   await Promise.allSettled(nativeTasks);
   try{if(connected&&await sdk.endConnection()!==true)throw failure();lane?.release();}
   catch{lane?.poison();emit({restartRequired:true,message:state.message+' Close and reopen the app before using App Store again.'});}
  })();return closeWork;
 };
 const finish=(phase,message,canRecover=false)=>{
  if(closed)return;emit({phase,busy:false,message,canRecover});resolveWork?.(phase==='completed');void close();
 };
 const uncertain=()=>finish(state.serverConfirmed?'confirmed_unfinished':'recovery_required',state.serverConfirmed
  ?(state.queueReceiptVerified?'Saved receipt verified. Finalization is still pending. Check again later.':'Purchase confirmed. Check your saved subscription before continuing.'):failure().message,true);
 const schedule=ms=>{clearTimeout(timer);timer=setTimeout(uncertain,ms);};
 const api={getSnapshot:()=>({...state}),subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  recover(){
   if(work)return work;if(!current())return Promise.resolve(false);
   work=new Promise(resolve=>resolveWork=resolve);emit({phase:'loading',busy:true,message:'Checking your existing purchase…'});schedule(lookupTimeoutMs);
   void Promise.resolve().then(async()=>{
    try{
     check();const context=(contextVersion===2?projectAppleQueueContext:projectApplePendingPurchase)(await loadContext({isCurrent:current}),userId);check();
     if(context.state==='none'){finish('no_attempt','No open Apple purchase attempt was found. No new purchase was started.');return;}
     const owned=contextVersion===2&&context.state==='owned';
     if(context.state!=='pending'&&!owned){uncertain();return;}
     lane=claimStoreConnection(sdk,failure);schedule(queueTimeoutMs);
     emit({phase:'checking_queue',message:'Checking unfinished App Store transactions…'});
     if(await native(()=>{connected=true;return sdk.initConnection();})!==true)throw failure();check();
     const rows=await native(()=>sdk.getPendingTransactionsIOS());check();
     if(!Array.isArray(rows)||rows.length>100)throw failure();
     // Require a definite account match before spending server verification
     // budget. Other Apple IDs/accounts/products remain entirely untouched.
     const allowedProducts=owned?new Set(context.products.map(plan=>plan.productId)):new Set([context.productId]);
     let matches=rows.filter(row=>row?.store==='apple'&&row.storeId==='apple'&&allowedProducts.has(row.productId)
      &&typeof row.appAccountToken==='string'&&row.appAccountToken.toLowerCase()===context.appAccountToken
      &&(!owned||row.originalTransactionIdentifierIOS===context.originalTransactionId)
      &&(row.environmentIOS==null||row.environmentIOS===context.environment)
      &&(row.appBundleIdIOS==null||row.appBundleIdIOS==='com.homeofferflow.agent')
      &&(row.currentPlanId==null||row.currentPlanId===row.productId)
      &&Number.isFinite(row.transactionDate)&&row.transactionDate>0
      &&(owned||row.transactionDate>=Date.parse(context.startedAt)-5000)&&row.transactionDate<=Date.now()+5000);
     if(owned&&!matches.length){finish('queue_empty','No unfinished receipts matched your saved Apple subscription. Your access is unchanged.');return;}
     if(contextVersion===1&&matches.length!==1||!matches.length){uncertain();return;}
     if(contextVersion===2){
      const unique=new Map();
      for(const item of matches){
       if(typeof item.transactionId!=='string'||!/^[1-9][0-9]{0,39}$/.test(item.transactionId)||item.id!==item.transactionId)throw failure();
       const previous=unique.get(item.transactionId);
       const signature=value=>JSON.stringify([value.productId,value.transactionDate,value.purchaseToken,value.purchaseState,value.quantity,value.quantityIOS,value.revocationDateIOS,value.isUpgradedIOS,value.originalTransactionIdentifierIOS]);
       if(previous&&signature(previous)!==signature(item))throw failure();unique.set(item.transactionId,item);
      }
      matches=[...unique.values()];
      // First-attempt v2 may see an initial receipt plus renewals. Do not select
      // across different unregistered originals; the server must establish one.
      if(!owned&&matches.length>1){const originals=new Set(matches.map(row=>row.originalTransactionIdentifierIOS));if(originals.size!==1||![...originals].every(id=>typeof id==='string'&&/^[1-9][0-9]{0,39}$/.test(id)))throw failure();}
      const hasJws=row=>typeof row.purchaseToken==='string'&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(row.purchaseToken);
      matches.sort((a,b)=>Number(b.purchaseState==='purchased')-Number(a.purchaseState==='purchased')||Number(hasJws(b))-Number(hasJws(a))||a.transactionDate-b.transactionDate||a.transactionId.length-b.transactionId.length||a.transactionId.localeCompare(b.transactionId));
     }
     const row=matches[0],remainingReceipts=matches.length-1;
     if(row.purchaseState==='pending'){finish('pending','Your purchase is still pending. No new purchase was started.',true);return;}
     if(row.purchaseState!=='purchased'||row.quantity!==1||row.quantityIOS!=null&&row.quantityIOS!==1
      ||typeof row.transactionId!=='string'||!/^[1-9][0-9]{0,39}$/.test(row.transactionId)||row.id!==row.transactionId
      ||!owned&&(row.revocationDateIOS!=null||row.isUpgradedIOS===true)||row.advancedCommerceInfoIOS!=null
      ||row.bundleOriginalTransactionIdIOS!=null||row.bundleProductIdIOS!=null)throw failure();
     // Copy before awaiting anything: external event objects cannot retarget
     // either verification inputs or the exact transaction finalized afterward.
     const receipt=Object.freeze({id:row.transactionId,transactionId:row.transactionId,productId:row.productId,
      store:'apple',storeId:'apple',purchaseState:'purchased',quantity:1,isAutoRenewing:row.isAutoRenewing===true,
      transactionDate:row.transactionDate,appAccountToken:context.appAccountToken});
     const supplied=row.purchaseToken;
     schedule(confirmationTimeoutMs);
     const signed=supplied==null?(typeof sdk.getTransactionJwsIOS==='function'
      ?await native(()=>sdk.getTransactionJwsIOS(receipt.productId)):undefined):supplied;
     check();
     receiptModel=(owned?createAppleQueueReceiptConfirmation:createAppleReceiptConfirmation)({intentId:context.intentId,environment:context.environment,
      receiptTransactionId:receipt.transactionId,isCurrent:current,refresh,
      confirm:(signedTransaction,{isCurrent})=>owned?confirmQueue({intentId:context.intentId,signedTransaction,isCurrent}):confirm({intentId:context.intentId,requestHash:context.requestHash,signedTransaction,isCurrent}),
      finish:()=>native(()=>sdk.finishTransaction({purchase:receipt,isConsumable:false}))});
     receiptModel.subscribe(value=>{if(!current())return;if(value.phase==='finalizing')schedule(finishTimeoutMs);emit(value.phase==='completed'&&contextVersion===2?{...value,remainingReceipts}:value);});
     await receiptModel.accept(signed);check();
     const result=receiptModel.getSnapshot();
     if(result.phase==='idle'){uncertain();return;}
     finish(result.phase,result.message,result.canRecover||result.phase==='completed'&&remainingReceipts>0);
    }catch(error){
     if(current()){
      if(['apple_pending_busy','apple_pending_restart'].includes(error?.code)){if(error.code==='apple_pending_restart')emit({restartRequired:true});finish('recovery_required',error.message,true);}
      else uncertain();
     }else if(!closed)void close();
    }
   });return work;
  },
  dispose(){alive=false;listeners.clear();return close();}
 };return Object.freeze(api);
}
