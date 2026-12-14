import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {projectGooglePlayPlans,createGooglePlayPlanLookup,describeGooglePricePhase,loadGooglePlanOptions} from '../src/billing/google-play-plans.mjs';
import {createGooglePlansCard} from '../src/billing/google-plans-card.mjs';
import {loadNativePurchaseEligibility} from '../src/api/native-purchase-eligibility.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';

const products=[{plan:'agent',billing:'monthly',productId:'hof.subscription',basePlanId:'monthly'},
 {plan:'agent',billing:'annual',productId:'hof.subscription',basePlanId:'annual'}];
const phase=(period='P1M',price='$49.00')=>({formattedPrice:price,priceAmountMicros:'49000000',priceCurrencyCode:'USD',billingPeriod:period,billingCycleCount:0,recurrenceMode:1});
const store=(configured=products)=>[{id:configured[0].productId,platform:'android',type:'subs',productStatusAndroid:'ok',displayPrice:'WRONG PRODUCT PRICE',
 subscriptionOffers:configured.map(p=>({id:p.basePlanId,basePlanIdAndroid:p.basePlanId,offerTokenAndroid:'PRIVATE_OFFER_TOKEN',
 pricingPhasesAndroid:{pricingPhaseList:[phase(p.billing==='monthly'?'P1M':'P1Y',p.billing==='monthly'?'$49.00':'$499.00')]}}))}];
const clone=value=>JSON.parse(JSON.stringify(value));
const wait=()=>{let resolve;return {promise:new Promise(r=>resolve=r),resolve:v=>resolve(v)};};
const fixture=()=>{const events=[];return {events,sdk:{initConnection:async()=>{events.push('connect');return true;},
 fetchProducts:async request=>{events.push(request);return store();},endConnection:async()=>{events.push('end');return true;}}};};

test('actual owned backend catalog drives one exact SDK subscription query; store phases supply prices',async()=>{
 const raw=JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./helpers/google-purchase-options-bridge.py',import.meta.url))],{encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));
 const owner='11111111-1111-4111-8111-111111111111',events=[],client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fictional'}}})}};
 const sdk={initConnection:async()=>{events.push('connect');return true;},endConnection:async()=>{events.push('end');return true;},fetchProducts:async request=>{events.push(request);return store(raw.eligible.products);}};
 const result=await loadGooglePlanOptions({isCurrent:()=>true,loadPrices:createGooglePlayPlanLookup({sdk}),
  loadOptions:()=>loadNativePurchaseEligibility(client,owner,'google',{version:2,fetchImpl:async(url,request)=>{
   assert.equal(request.method,'GET');assert.equal(request.body,undefined);assert.equal(new URL(url).searchParams.get('nativePurchaseEligibilityVersion'),'2');return Response.json(raw.eligible);}})});
 assert.equal(result.state,'ready');assert.deepEqual(events,['connect',{skus:[raw.eligible.products[0].productId],type:'subs'},'end']);
 assert.equal(result.plans[0].offers[0].phases[0].price,'$49.00');assert.equal(result.plans[1].offers[0].phases[0].price,'$499.00');
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE|WRONG PRODUCT PRICE|offerToken|productId|basePlanId/);
});

test('trial and introductory phases retain their complete billing periods before the actual recurring price',()=>{
 const rows=store();rows[0].subscriptionOffers[0].pricingPhasesAndroid.pricingPhaseList.unshift({...phase('P1W','$0.00'),priceAmountMicros:'0',recurrenceMode:2,billingCycleCount:1});
 const plans=projectGooglePlayPlans(products,rows),phases=plans[0].offers[0].phases;
 assert.equal(phases.length,2);assert.match(describeGooglePricePhase(phases[0]),/\$0.00.*every week for 1 billing period, then:/);
 assert.match(describeGooglePricePhase(phases[1]),/\$49.00.*every month; renews automatically/);
 assert.match(describeGooglePricePhase(plans[1].offers[0].phases[0]),/\$499.00.*every year/);
});

test('missing or ambiguous SKU, wrong base plan, foreign platform and product-level fallback are refused',()=>{
 for(const mutate of [r=>r.pop(),r=>r.push(clone(r[0])),r=>r[0].id='other',r=>r[0].platform='ios',r=>r[0].type='in-app',
  r=>r[0].productStatusAndroid='no-offers-available',r=>r[0].subscriptionOffers.pop(),r=>r[0].subscriptionOffers[0].basePlanIdAndroid='other',
  r=>r[0].subscriptionOffers.push(clone(r[0].subscriptionOffers[0])),r=>r[0].subscriptionOffers[0].installmentPlanDetailsAndroid={}]){
  const rows=store();mutate(rows);assert.throws(()=>projectGooglePlayPlans(products,rows));
 }
 for(const p of [[],[products[0]],products.map(p=>({...p,billing:'monthly'})),products.map(p=>({...p,basePlanId:'BAD'}))])assert.throws(()=>projectGooglePlayPlans(p,store()));
});

test('malformed prices, renewal cadence, cycles, currency changes and truncated trial schedules never become plan prices',()=>{
 for(const change of [{formattedPrice:''},{formattedPrice:'PRIVATE\n'},{priceCurrencyCode:'usd'},{priceAmountMicros:'-1'},
  {billingPeriod:'P12M'},{billingPeriod:'P1W'},{recurrenceMode:2},{billingCycleCount:1}]){
  const rows=store();Object.assign(rows[0].subscriptionOffers[0].pricingPhasesAndroid.pricingPhaseList[0],change);
  assert.throws(()=>projectGooglePlayPlans(products,rows));
 }
 const rows=store(),phases=rows[0].subscriptionOffers[0].pricingPhasesAndroid.pricingPhaseList;
 phases.unshift({...phase('P1W'),priceCurrencyCode:'EUR',recurrenceMode:2,billingCycleCount:1});assert.throws(()=>projectGooglePlayPlans(products,rows));
});

test('free/current access, uncertain billing and disabled configuration avoid every store operation',async()=>{
 for(const state of ['has_access','billing_recovery_required','checkout_pending']){
  const value=await loadGooglePlanOptions({loadOptions:async()=>({decision:state,productsConfigured:true,products}),loadPrices:assert.fail,isCurrent:()=>true});assert.equal(value.state,state);
 }
 assert.equal((await loadGooglePlanOptions({loadOptions:async()=>({decision:'eligible',productsConfigured:false}),loadPrices:assert.fail,isCurrent:()=>true})).state,'unavailable');
 let current=true;await assert.rejects(loadGooglePlanOptions({isCurrent:()=>current,loadOptions:async()=>{current=false;return {decision:'eligible',productsConfigured:true,products};},loadPrices:assert.fail}));
});

test('connection must succeed and every failure is sanitized with one teardown and no retry',async()=>{
 for(const stage of ['connect','fetch']){
  const f=fixture();if(stage==='connect')f.sdk.initConnection=async()=>{f.events.push('connect');throw Error('PRIVATE');};
  else f.sdk.fetchProducts=async()=>{f.events.push('fetch');throw Error('PRIVATE');};
  await assert.rejects(createGooglePlayPlanLookup({sdk:f.sdk})({products}),e=>!e.message.includes('PRIVATE'));
  assert.deepEqual(f.events,stage==='connect'?['connect','end']:['connect','fetch','end']);
 }
 const f=fixture();f.sdk.initConnection=async()=>false;await assert.rejects(createGooglePlayPlanLookup({sdk:f.sdk})({products}));assert.deepEqual(f.events,['end']);
});

test('timeouts keep the native connection lane owned until late I/O and teardown actually settle',async()=>{
 const pending=wait(),f=fixture();f.sdk.fetchProducts=()=>pending.promise;
 const lookup=createGooglePlayPlanLookup({sdk:f.sdk,timeoutMs:5});await assert.rejects(lookup({products}));
 await assert.rejects(lookup({products}),{code:'google_plans_busy'});assert.deepEqual(f.events,['connect']);
 pending.resolve(store());await new Promise(r=>setImmediate(r));assert.deepEqual(f.events,['connect','end']);
 f.sdk.fetchProducts=async()=>store();assert.equal((await lookup({products})).length,2);
});

test('uncertain disconnect stays closed and stale account results during disconnect are discarded',async()=>{
 const f=fixture();f.sdk.endConnection=async()=>false;const lookup=createGooglePlayPlanLookup({sdk:f.sdk});
 await assert.rejects(lookup({products}),{code:'google_plans_restart'});await assert.rejects(lookup({products}),{code:'google_plans_restart'});
 const g=fixture(),pending=wait();let current=true;g.sdk.endConnection=()=>pending.promise;
 const work=createGooglePlayPlanLookup({sdk:g.sdk})({products,isCurrent:()=>current});await new Promise(r=>setImmediate(r));current=false;pending.resolve(true);await assert.rejects(work);
});

test('plan card makes no mount request, shares rapid presses, and renders all renewal phases without a purchase action',async()=>{
 const pending=wait();let count=0;
 const ui=listingInterviewHost({onLoad:()=>{count++;return pending.promise;}},{factory:createGooglePlansCard});assert.equal(count,0);
 const press=ui.button('Review Google Play plans').props.onPress,work=press();await press();ui.render();assert.equal(count,1);assert.equal(ui.button('Checking Google Play plans').props.disabled,true);
 pending.resolve({state:'ready',plans:projectGooglePlayPlans(products,store())});await work;ui.render();
 assert.match(ui.text,/Monthly plan/);assert.match(ui.text,/Annual plan/);assert.match(ui.text,/\$49.00.*every month/);assert.match(ui.text,/\$499.00.*every year/);
 assert.match(ui.text,/does not start a purchase/);assert.equal(ui.nodes.filter(n=>n.type==='Pressable').length,1);ui.unmount();
});

test('account callback changes, profile edits and unmount suppress old plan results and old buttons',async()=>{
 for(const action of ['replace','disable','unmount']){
  const pending=wait();let calls=0;const ui=listingInterviewHost({onLoad:()=>{calls++;return pending.promise;}},{factory:createGooglePlansCard});
  const old=ui.button('Review Google Play plans').props.onPress,work=old();
  if(action==='replace')ui.render({onLoad:async()=>({state:'has_access'})});else if(action==='disable')ui.render({disabled:true});else ui.unmount();
  const before=ui.updates.length;pending.resolve({state:'ready',plans:projectGooglePlayPlans(products,store())});await work;await old();assert.equal(calls,1);assert.equal(ui.updates.length,before);if(action!=='unmount')ui.unmount();
 }
});

test('app uses lazy native SDK and Android-only account-scoped plan UI; package/plugin are pinned',()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8'),bridge=readFileSync(new URL('../src/billing/google-play-native.mjs',import.meta.url),'utf8');
 assert.match(app,/Platform.OS === 'android' && <NativeGooglePlansCard key=\{workspace.account.userId\}/);
 assert.match(app,/onLoadGooglePlans=\{loadMyGooglePlans\}/);assert.match(app,/loadGooglePlanOptions\(\{isCurrent:current/);
 assert.match(bridge,/await import\('expo-iap'\)/);assert.doesNotMatch(bridge,/requestPurchase|finishTransaction|restorePurchases|acknowledgePurchase/);
 assert.equal(JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).dependencies['expo-iap'],'6.7.3');
 assert.ok(JSON.parse(readFileSync(new URL('../app.json',import.meta.url))).expo.plugins.includes('expo-iap'));
});
