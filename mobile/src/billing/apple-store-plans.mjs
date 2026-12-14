import {createReadOnlyStorePlanLookup} from './store-plan-lookup.mjs';
const failure=(kind='unconfirmed')=>Object.assign(Error(kind==='busy'?'App Store plan details are already being checked.'
 :kind==='restart'?'Close and reopen the app before checking App Store plans again.'
 :'App Store plan prices could not be confirmed. Try again later.'),{code:'apple_plans_'+kind});
const text=value=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=96&&!/[\x00-\x1f\x7f]/.test(value);
const amount=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1e12;
const count=value=>typeof value==='string'&&/^[1-9]\d{0,3}$/.test(value)?Number(value):typeof value==='number'&&Number.isInteger(value)?value:NaN;
const period=value=>{
 const number=count(value?.value),unit={day:'D',week:'W',month:'M',year:'Y'}[value?.unit];
 if(!unit||!(number>=1&&number<=1200))throw failure();
 return 'P'+number+unit;
};
function descriptors(configured){
 if(!Array.isArray(configured)||configured.length!==2)throw failure();
 const ids=new Set(),cycles=new Set();
 return configured.map(plan=>{
  if(plan?.plan!=='agent'||!['monthly','annual'].includes(plan.billing)||cycles.has(plan.billing)
   ||typeof plan.productId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/.test(plan.productId)
   ||/^(?:sk_live_|sk_test_|rk_live_|rk_test_|whsec_|sb_secret_|eyJ|price_)/.test(plan.productId)||ids.has(plan.productId))throw failure();
  ids.add(plan.productId);cycles.add(plan.billing);return {plan:'agent',billing:plan.billing,productId:plan.productId};
 });
}
function selected(configured,products){
 const plans=descriptors(configured);
 if(!Array.isArray(products)||products.length>8)throw failure();
 return plans.map(plan=>{
  const rows=products.filter(row=>row?.id===plan.productId);
  if(rows.length!==1)throw failure();
  const product=rows[0],renewal=period({unit:product.subscriptionPeriodUnitIOS,value:product.subscriptionPeriodNumberIOS});
  if(product.platform!=='ios'||product.type!=='subs'||product.typeIOS!=='auto-renewable-subscription'
   ||!text(product.displayPrice)||!amount(product.price)||product.price<=0||!/^[A-Z]{3}$/.test(product.currency||'')
   ||(plan.billing==='monthly'?renewal!=='P1M':!['P1Y','P12M'].includes(renewal))
   ||product.bundledSubscriptionsIOS!=null&&(!Array.isArray(product.bundledSubscriptionsIOS)||product.bundledSubscriptionsIOS.length))throw failure();
  return {plan,product,renewal};
 });
}
function introductory(offers){
 if(offers==null)return [];
 if(!Array.isArray(offers)||offers.length>20)throw failure();
 const rows=offers.filter(row=>row?.type==='introductory');
 if(rows.length>1)throw failure();
 return rows;
}
function introPhase(offer,currency){
 if(!text(offer.displayPrice)||!amount(offer.price)||offer.currency!=null&&offer.currency!==currency
  ||!['free-trial','pay-as-you-go','pay-up-front'].includes(offer.paymentMode)
  ||offer.paymentMode==='free-trial'&&offer.price!==0
  ||offer.paymentMode!=='free-trial'&&offer.price<=0)throw failure();
 const cycles=count(offer.periodCount);if(!(cycles>=1&&cycles<=1200))throw failure();
 return {price:offer.displayPrice,currency,period:period(offer.period),cycles,renews:false,mode:offer.paymentMode};
}
export function projectAppleStorePlans(configured,products,eligibility=new Map()){
 return selected(configured,products).map(({plan,product,renewal})=>{
  const terms=product.pricingTermsIOS;
  if(terms!=null&&(!Array.isArray(terms)||terms.length>4))throw failure();
  const variants=terms?.length?terms:[null],planTypes=new Set();
  const offers=variants.map(term=>{
   let final={price:product.displayPrice,currency:product.currency,period:renewal,cycles:0,renews:true},commitment;
   if(term){
    if(!['monthly','up-front'].includes(term.billingPlanType)||planTypes.has(term.billingPlanType)||!text(term.billingDisplayPrice)||!amount(term.billingPrice)||term.billingPrice<=0
     ||!text(term.commitmentInfo?.displayPrice)||!amount(term.commitmentInfo.price)||term.commitmentInfo.price<=0)throw failure();
    planTypes.add(term.billingPlanType);
    const billingPeriod=period(term.billingPeriod),commitmentPeriod=period(term.commitmentInfo.period);
    if(term.billingPlanType==='monthly'&&(billingPeriod!=='P1M'||!['P1Y','P12M'].includes(commitmentPeriod))
     ||term.billingPlanType==='up-front'&&(billingPeriod!==commitmentPeriod||term.billingPrice!==term.commitmentInfo.price))throw failure();
    final={...final,price:term.billingDisplayPrice,period:billingPeriod,commitment:true};
    commitment={price:term.commitmentInfo.displayPrice,currency:product.currency,period:commitmentPeriod};
   }
   const intros=introductory(term?term.subscriptionOffers:product.subscriptionOffers);
   const phases=[],qualified=intros.length&&eligibility.get(product.subscriptionGroupIdIOS);
   // Never infer Apple-account eligibility from a HomeOfferFlow subscription.
   if(qualified===true)phases.push(introPhase(intros[0],product.currency));
   const legacy=!term&&!intros.length&&['free-trial','pay-as-you-go','pay-up-front'].includes(product.introductoryPricePaymentModeIOS);
   return {phases:[...phases,final],...(commitment?{commitment}:{}),
    ...((intros.length&&qualified!==true&&qualified!==false)||legacy?{note:'Showing standard prices. Introductory offer eligibility or terms could not be confirmed.'}:{})};
  });
  return {billing:plan.billing,offers};
 }).sort((a,b)=>a.billing==='monthly'?-1:1);
}
export function createAppleStorePlanLookup({sdk,timeoutMs=30000}){
 return createReadOnlyStorePlanLookup({sdk,timeoutMs,validate:descriptors,failure,
  load:async({sdk,products,check})=>(await readAppleStoreProducts({sdk,products,check})).plans});
}
// Purchase sessions retain the same SDK lane and need private term descriptors
// as well as the unchanged public price projection. No store action here.
export async function readAppleStoreProducts({sdk,products,check,native=operation=>operation()}){
   products=descriptors(products);
   const rows=await native(()=>sdk.fetchProducts({skus:products.map(row=>row.productId),type:'subs'}));check();
   const matched=selected(products,rows),eligibility=new Map();
   for(const {product} of matched){
    const groups=product.pricingTermsIOS?.length?product.pricingTermsIOS.map(term=>term.subscriptionOffers):[product.subscriptionOffers];
    if(!groups.some(offers=>introductory(offers).length))continue;
    const group=product.subscriptionGroupIdIOS;
    if(!text(group)||eligibility.has(group))continue;
    let value;
    if(typeof sdk.isEligibleForIntroOfferIOS==='function'){
     try{value=await native(()=>sdk.isEligibleForIntroOfferIOS(group));}catch{/* An unconfirmed intro does not change the standard price. */}
     check();
    }
    eligibility.set(group,typeof value==='boolean'?value:undefined);
   }
   return {rows,plans:projectAppleStorePlans(products,rows,eligibility),eligibility};
}
export async function loadApplePlanOptions({loadOptions,loadPrices,isCurrent}){
 const check=()=>{if(!isCurrent())throw failure();};
 check();const options=await loadOptions({isCurrent});check();
 if(!['eligible','has_access','billing_recovery_required','checkout_pending'].includes(options?.decision))throw failure();
 if(options.decision!=='eligible')return {state:options.decision};
 if(options.productsConfigured!==true)return {state:'unavailable'};
 const products=descriptors(options.products),plans=await loadPrices({products,isCurrent});check();
 return {state:'ready',plans};
}
const interval=code=>{
 const [,number,unit]=/^P(\d+)([DWMY])$/.exec(code),label={D:'day',W:'week',M:'month',Y:'year'}[unit];
 return Number(number)===1?label:`${number} ${label}s`;
};
const duration=(code,cycles=1)=>{
 const [,number,unit]=/^P(\d+)([DWMY])$/.exec(code),count=Number(number)*cycles,label={D:'day',W:'week',M:'month',Y:'year'}[unit];
 return `${count} ${label}${count===1?'':'s'}`;
};
export function describeApplePricePhase(phase){
 const price=`${phase.price} (${phase.currency})`,unit=interval(phase.period);
 if(phase.renews)return phase.commitment?`${price} billed every ${unit}.`:`${price} every ${unit}; renews automatically.`;
 if(phase.mode==='free-trial')return `Free trial for ${duration(phase.period,phase.cycles)}, then:`;
 if(phase.mode==='pay-up-front')return `One payment of ${price} for ${duration(phase.period,phase.cycles)}, then:`;
 return `${price} every ${unit} for ${phase.cycles} billing ${phase.cycles===1?'period':'periods'}, then:`;
}
export const describeAppleCommitment=value=>`Commitment: ${value.price} (${value.currency}) over ${duration(value.period)}. Renews automatically after this period.`;
