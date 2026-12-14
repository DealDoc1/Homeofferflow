const blank=()=>({expanded:false,busy:false,review:null,accepted:false,message:'',error:''});
const clone=value=>JSON.parse(JSON.stringify(value));
export function createBillingCancellation({load,confirm,isCurrent=()=>true,now=()=>Date.now()}){
 let active=true,state=blank(),epoch=0,pending=null;const listeners=new Set();
 const current=()=>active&&isCurrent(),snapshot=()=>clone(current()?state:blank());
 const emit=patch=>{if(!current())return;state={...state,...patch};for(const fn of listeners)fn(snapshot());};
 async function refresh(){
  if(!current()||pending)return false;
  const attempt=++epoch;pending=attempt;emit({expanded:true,busy:true,review:null,accepted:false,message:'',error:''});
  const owned=()=>current()&&epoch===attempt;
  try{const review=await load({isCurrent:owned});if(!owned())return false;emit({review});return true;}
  catch(error){if(owned())emit({error:error?.code==='billing_cancellation_server_version'?'Renewal management is not available in this app version yet.':'Renewal details could not be checked. Check again before making a request.'});return false;}
  finally{if(owned()){pending=null;emit({busy:false});}}
 }
 async function submit(receipt){
  const review=state.review;
  if(!current()||pending||!state.expanded||!state.accepted||!review||review.reviewReceipt!==receipt||review.state!=='eligible'||!review.available||!review.mutationSupported)return false;
  if(!Number.isFinite(Date.parse(review.reviewExpiresAt))||now()>=Date.parse(review.reviewExpiresAt)){
   emit({review:null,accepted:false,error:'This review expired. Check the latest renewal details and confirm again.'});return false;
  }
  const attempt=++epoch;pending=attempt;
  // Remove the capability before awaiting: stale controls and retries cannot send it again.
  emit({busy:true,accepted:false,review:{...review,reviewReceipt:null,reviewExpiresAt:null},message:'',error:''});
  const owned=()=>current()&&epoch===attempt;
  try{
   const result=await confirm({review:clone(review),isCurrent:owned});if(!owned())return false;
   const certain=['scheduled','already_scheduled','already_ended'].includes(result?.outcome);
   emit({review:result?.current?{...result.current,available:true,mutationSupported:false,reviewReceipt:null,reviewExpiresAt:null}:null,
    message:certain?(result.outcome==='already_ended'?'The subscription has already ended.': 'Cancellation is scheduled for '+review.periodEnd.slice(0,10)+' (UTC). No refund was requested.'):'The request could not be confirmed. Check the latest status before making another request.'});
   return certain;
  }catch{if(owned())emit({review:null,error:'The request could not be confirmed. It may have taken effect. Check the latest status before making another request.'});return false;}
  finally{if(owned()){pending=null;emit({busy:false});}}
 }
 return Object.freeze({getSnapshot:snapshot,isCurrent:current,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},open:refresh,refresh,submit,
  accept(receipt,accepted){if(current()&&!pending&&state.expanded&&state.review?.reviewReceipt===receipt&&receipt&&typeof accepted==='boolean')emit({accepted});},
  hide(){if(!current())return;epoch++;pending=null;emit(blank());},
  dispose(){active=false;epoch++;pending=null;state=blank();listeners.clear();}});
}
