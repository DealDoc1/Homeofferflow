// Read-only store metadata. Product-level prices cannot identify a base plan.
import {createReadOnlyStorePlanLookup} from './store-plan-lookup.mjs';
const failure=(code='google_plans_unconfirmed')=>Object.assign(Error(code==='google_plans_busy'
 ?'Google Play plan details are already being checked.'
 :code==='google_plans_restart'?'Close and reopen the app before checking Google Play plans again.'
 :'Google Play plan prices could not be confirmed. Try again later.'),{code});
const text=value=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=96&&!/[\x00-\x1f\x7f]/.test(value);
function descriptors(configured){
 if(!Array.isArray(configured)||configured.length!==2)throw failure();
 const cycles=new Set(),ids=new Set();
 return configured.map(plan=>{
  if(plan?.plan!=='agent'||!['monthly','annual'].includes(plan.billing)||cycles.has(plan.billing)
   ||typeof plan.productId!=='string'||!/^[a-z0-9][a-z0-9_.]{0,39}$/.test(plan.productId)
   ||typeof plan.basePlanId!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(plan.basePlanId)
   ||ids.has(plan.productId+':'+plan.basePlanId))throw failure();
  cycles.add(plan.billing);ids.add(plan.productId+':'+plan.basePlanId);
  return {plan:'agent',billing:plan.billing,productId:plan.productId,basePlanId:plan.basePlanId};
 });
}
export function projectGooglePlayPlans(configured,products){
 const plans=descriptors(configured);
 if(!Array.isArray(products)||products.length>8)throw failure();
 return plans.map(plan=>{
  const matches=products.filter(row=>row?.id===plan.productId);
  if(matches.length!==1)throw failure();
  const product=matches[0];
  if(product.platform!=='android'||product.type!=='subs'||product.productStatusAndroid!=='ok'
   ||!Array.isArray(product.subscriptionOffers)||product.subscriptionOffers.length>20)throw failure();
  const matched=product.subscriptionOffers.filter(row=>row?.basePlanIdAndroid===plan.basePlanId);
  if(!matched.length)throw failure();
  const offers=new Set();
  const prices=matched.map(offer=>{
   if(typeof offer.id!=='string'||offer.id.length>128||/[\x00-\x1f\x7f]/.test(offer.id)||offers.has(offer.id)
    ||offer.installmentPlanDetailsAndroid!=null)throw failure();
   offers.add(offer.id);
   const phases=offer.pricingPhasesAndroid?.pricingPhaseList;
   if(!Array.isArray(phases)||!phases.length||phases.length>8)throw failure();
   let currency;
   return {phases:phases.map((phase,index)=>{
    const last=index===phases.length-1;
    if(!text(phase?.formattedPrice)||typeof phase.priceCurrencyCode!=='string'||!/^[A-Z]{3}$/.test(phase.priceCurrencyCode)
     ||typeof phase.priceAmountMicros!=='string'||!/^\d{1,16}$/.test(phase.priceAmountMicros)
     ||typeof phase.billingPeriod!=='string'||!/^P[1-9]\d{0,2}[DWMY]$/.test(phase.billingPeriod)
     ||!Number.isInteger(phase.billingCycleCount)||phase.billingCycleCount<0||phase.billingCycleCount>1200
     ||(last?(phase.recurrenceMode!==1||phase.billingCycleCount!==0||phase.billingPeriod!==(plan.billing==='monthly'?'P1M':'P1Y'))
       :(phase.recurrenceMode!==2||phase.billingCycleCount<1))
     ||currency&&currency!==phase.priceCurrencyCode)throw failure();
    currency=phase.priceCurrencyCode;
    return {price:phase.formattedPrice,currency,period:phase.billingPeriod,cycles:phase.billingCycleCount,renews:last};
   })};
  });
  return {billing:plan.billing,offers:prices};
 }).sort((a,b)=>a.billing==='monthly'?-1:1);
}

export function createGooglePlayPlanLookup({sdk,timeoutMs=30000}){
 return createReadOnlyStorePlanLookup({sdk,timeoutMs,validate:descriptors,
  failure:kind=>failure(kind==='busy'?'google_plans_busy':kind==='restart'?'google_plans_restart':undefined),
  load:async({sdk,products,check})=>{
   const value=await sdk.fetchProducts({skus:Array.from(new Set(products.map(row=>row.productId))),type:'subs'});
   check();return projectGooglePlayPlans(products,value);
  }});
}

export function describeGooglePricePhase(phase){
 const match=/^P(\d+)([DWMY])$/.exec(phase.period),count=Number(match[1]);
 const unit={D:'day',W:'week',M:'month',Y:'year'}[match[2]];
 const interval=count===1?unit:`${count} ${unit}s`;
 return phase.renews?`${phase.price} (${phase.currency}) every ${interval}; renews automatically.`
  :`${phase.price} (${phase.currency}) every ${interval} for ${phase.cycles} billing ${phase.cycles===1?'period':'periods'}, then:`;
}

export async function loadGooglePlanOptions({loadOptions,loadPrices,isCurrent}){
 const check=()=>{if(!isCurrent())throw failure();};
 check();const options=await loadOptions({isCurrent});check();
 if(!['eligible','has_access','billing_recovery_required','checkout_pending'].includes(options?.decision))throw failure();
 if(options.decision!=='eligible')return {state:options.decision};
 if(options.productsConfigured!==true)return {state:'unavailable'};
 const products=descriptors(options.products);
 const plans=await loadPrices({products,isCurrent});check();
 return {state:'ready',plans};
}
