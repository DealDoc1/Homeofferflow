import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {projectAppleStorePlans,createAppleStorePlanLookup,loadApplePlanOptions,describeApplePricePhase,describeAppleCommitment} from '../src/billing/apple-store-plans.mjs';
import {createGooglePlayPlanLookup} from '../src/billing/google-play-plans.mjs';
import {createApplePlansCard} from '../src/billing/apple-plans-card.mjs';
import {loadNativePurchaseEligibility} from '../src/api/native-purchase-eligibility.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const products=[{plan:'agent',billing:'monthly',productId:'hof.apple.monthly'},{plan:'agent',billing:'annual',productId:'hof.apple.annual'}];
const store=(configured=products)=>configured.map(p=>({id:p.productId,platform:'ios',type:'subs',typeIOS:'auto-renewable-subscription',
 displayPrice:p.billing==='monthly'?'$49.00':'$499.00',price:p.billing==='monthly'?49:499,currency:'USD',
 subscriptionPeriodNumberIOS:'1',subscriptionPeriodUnitIOS:p.billing==='monthly'?'month':'year',subscriptionGroupIdIOS:'fictional-group',
 subscriptionOffers:[],jsonRepresentationIOS:'PRIVATE_JWS'}));
const intro=(updates={})=>({id:'intro',type:'introductory',displayPrice:'$0.00',price:0,currency:'USD',paymentMode:'free-trial',period:{unit:'week',value:1},periodCount:1,...updates});
const fixture=()=>{const events=[];return {events,sdk:{initConnection:async()=>{events.push('connect');return true;},
 fetchProducts:async request=>{events.push(request);return store();},isEligibleForIntroOfferIOS:async group=>{events.push({group});return true;},endConnection:async()=>{events.push('end');return true;}}};};
const wait=()=>{let resolve;return {promise:new Promise(r=>resolve=r),resolve:v=>resolve(v)};};
const commitment=(type='monthly')=>({billingPlanType:type,billingDisplayPrice:type==='monthly'?'$49.00':'$588.00',billingPrice:type==='monthly'?49:588,
 billingPeriod:{unit:type==='monthly'?'month':'year',value:1},commitmentInfo:{displayPrice:'$588.00',price:588,period:{unit:'year',value:1}}});

test('actual authenticated Apple catalog drives an exact native query and localized recurring prices',async()=>{
 const raw=JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./helpers/native-purchase-eligibility-bridge.py',import.meta.url))],{encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}})).empty;
 const owner='11111111-1111-4111-8111-111111111111',f=fixture();f.sdk.fetchProducts=async request=>{f.events.push(request);return store(raw.products);};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fictional'}}})}};
 const value=await loadApplePlanOptions({isCurrent:()=>true,loadPrices:createAppleStorePlanLookup({sdk:f.sdk}),
  loadOptions:()=>loadNativePurchaseEligibility(client,owner,'apple',{fetchImpl:async(url,request)=>{assert.equal(request.method,'GET');assert.equal(new URL(url).searchParams.get('store'),'apple');return Response.json(raw);}})});
 assert.equal(value.state,'ready');assert.deepEqual(f.events,['connect',{skus:raw.products.map(p=>p.productId),type:'subs'},'end']);
 assert.match(describeApplePricePhase(value.plans[0].offers[0].phases[0]),/\$49.00.*every month/);
 assert.match(describeApplePricePhase(value.plans[1].offers[0].phases[0]),/\$499.00.*every year/);
 assert.doesNotMatch(JSON.stringify(value),/PRIVATE|productId|subscriptionGroup|jsonRepresentation/);
});

test('free trials require actual group eligibility and one group check covers both matching products',async()=>{
 const f=fixture();f.sdk.fetchProducts=async()=>store().map(p=>({...p,subscriptionOffers:[intro()]}));
 const result=await createAppleStorePlanLookup({sdk:f.sdk})({products});
 assert.equal(f.events.filter(e=>e?.group).length,1);
 for(const row of result){assert.equal(row.offers[0].phases.length,2);assert.match(describeApplePricePhase(row.offers[0].phases[0]),/Free trial for 1 week, then:/);}
 f.sdk.isEligibleForIntroOfferIOS=async()=>false;const regular=await createAppleStorePlanLookup({sdk:f.sdk})({products});
 assert.equal(regular[0].offers[0].phases.length,1);assert.equal(regular[0].offers[0].note,undefined);
});

test('unconfirmed eligibility, legacy incomplete introductory terms and promotional offers do not promise an intro price',async()=>{
 const f=fixture();f.sdk.fetchProducts=async()=>store().map(p=>({...p,subscriptionOffers:[intro()]}));f.sdk.isEligibleForIntroOfferIOS=async()=>{throw Error('PRIVATE');};
 const rows=await createAppleStorePlanLookup({sdk:f.sdk})({products});assert.equal(rows[0].offers[0].phases.length,1);assert.match(rows[0].offers[0].note,/standard prices/);
 const legacy=store();legacy[0].introductoryPricePaymentModeIOS='free-trial';assert.match(projectAppleStorePlans(products,legacy)[0].offers[0].note,/could not be confirmed/);
 const promo=store();promo[0].subscriptionOffers=[intro({type:'promotional',displayPrice:'PRIVATE'})];assert.doesNotMatch(JSON.stringify(projectAppleStorePlans(products,promo)),/PRIVATE|free-trial/);
});

test('introductory pay-as-you-go and upfront amounts remain distinct before the regular renewal amount',()=>{
 for(const mode of ['pay-as-you-go','pay-up-front']){
  const rows=store();rows[0].subscriptionOffers=[intro({displayPrice:'$9.99',price:9.99,paymentMode:mode,period:{unit:'month',value:1},periodCount:3})];
  const offer=projectAppleStorePlans(products,rows,new Map([['fictional-group',true]]))[0].offers[0];
  assert.equal(offer.phases.length,2);assert.match(describeApplePricePhase(offer.phases[0]),mode==='pay-up-front'?/One payment.*for 3 months/:/every month for 3 billing periods/);
  assert.match(describeApplePricePhase(offer.phases[1]),/\$49.00.*renews automatically/);
 }
});

test('monthly installments expose the full yearly commitment alongside upfront alternatives',()=>{
 const rows=store();rows[1].pricingTermsIOS=[commitment(),commitment('up-front')];
 const annual=projectAppleStorePlans(products,rows)[1];assert.equal(annual.offers.length,2);
 assert.equal(describeApplePricePhase(annual.offers[0].phases[0]),'$49.00 (USD) billed every month.');
 assert.equal(describeAppleCommitment(annual.offers[0].commitment),'Commitment: $588.00 (USD) over 1 year. Renews automatically after this period.');
 assert.match(describeApplePricePhase(annual.offers[1].phases[0]),/\$588.00.*every year/);
 assert.equal(annual.offers[0].phases[0].price,'$49.00');assert.notEqual(annual.offers[0].phases[0].price,rows[1].displayPrice);
});

test('term-specific intro offers never borrow a product-level or different billing-plan offer',()=>{
 const rows=store();rows[1].subscriptionOffers=[intro()];rows[1].pricingTermsIOS=[commitment(),{...commitment('up-front'),subscriptionOffers:[intro()]}];
 const annual=projectAppleStorePlans(products,rows,new Map([['fictional-group',true]]))[1];
 assert.equal(annual.offers[0].phases.length,1);assert.equal(annual.offers[1].phases.length,2);
});

test('wrong products, cadence, bundles, malformed prices and unsupported commitment types refuse misleading prices',()=>{
 for(const mutate of [r=>r.pop(),r=>r.push(r[0]),r=>r[0].id='foreign',r=>r[0].platform='android',r=>r[0].typeIOS='subscription-bundle',
  r=>r[0].subscriptionPeriodUnitIOS='year',r=>r[0].subscriptionPeriodNumberIOS=true,r=>r[0].price=Infinity,r=>r[0].displayPrice='bad\n',
  r=>r[0].currency='usd',r=>r[0].bundledSubscriptionsIOS=[{}],r=>r[1].pricingTermsIOS=[{...commitment(),billingPlanType:'unknown'}],
  r=>r[1].pricingTermsIOS=[commitment(),commitment()],r=>r[1].pricingTermsIOS=[{...commitment('up-front'),billingPrice:49}],
  r=>r[1].pricingTermsIOS=[{...commitment(),commitmentInfo:null}],r=>r[1].pricingTermsIOS=[{...commitment(),billingPeriod:{unit:'week',value:1}}]]){
  const rows=store();mutate(rows);assert.throws(()=>projectAppleStorePlans(products,rows));
 }
 assert.throws(()=>projectAppleStorePlans([products[0],products[0]],store()));
 const annual=store();annual[1].subscriptionPeriodUnitIOS='month';annual[1].subscriptionPeriodNumberIOS='12';assert.equal(projectAppleStorePlans(products,annual)[1].offers[0].phases[0].period,'P12M');
});

test('eligible introductory offers need complete period, amount, currency and mode evidence',()=>{
 for(const change of [{price:9},{paymentMode:'unknown'},{period:null},{periodCount:0},{periodCount:true},{currency:'EUR'},{displayPrice:''}]){
  const rows=store();rows[0].subscriptionOffers=[intro(change)];assert.throws(()=>projectAppleStorePlans(products,rows,new Map([['fictional-group',true]])));
 }
});

test('existing/free access and unresolved billing avoid native calls; account changes suppress late metadata',async()=>{
 for(const decision of ['has_access','billing_recovery_required','checkout_pending'])assert.equal((await loadApplePlanOptions({isCurrent:()=>true,loadOptions:async()=>({decision}),loadPrices:assert.fail})).state,decision);
 assert.equal((await loadApplePlanOptions({isCurrent:()=>true,loadOptions:async()=>({decision:'eligible',productsConfigured:false}),loadPrices:assert.fail})).state,'unavailable');
 let current=true;await assert.rejects(loadApplePlanOptions({isCurrent:()=>current,loadOptions:async()=>({decision:'eligible',productsConfigured:true,products}),loadPrices:async()=>{current=false;return [];} }));
});

test('Apple and Google metadata share the actual SDK lane through noncancellable work and late disconnect',async()=>{
 const f=fixture(),pending=wait();f.sdk.fetchProducts=()=>pending.promise;
 const apple=createAppleStorePlanLookup({sdk:f.sdk,timeoutMs:5}),work=apple({products});await assert.rejects(work);
 const google=createGooglePlayPlanLookup({sdk:f.sdk});const googleProducts=products.map((p,i)=>({...p,productId:'hof.google',basePlanId:i?'annual':'monthly'}));
 await assert.rejects(google({products:googleProducts}),{code:'google_plans_busy'});assert.deepEqual(f.events,['connect']);
 pending.resolve(store());await new Promise(r=>setImmediate(r));assert.deepEqual(f.events,['connect','end']);
 f.sdk.fetchProducts=async()=>store();assert.equal((await apple({products})).length,2);
});

test('account switch during eligibility or disconnect, and uncertain native teardown, never publish prices',async()=>{
 const f=fixture(),pending=wait();let current=true;f.sdk.fetchProducts=async()=>store().map(p=>({...p,subscriptionOffers:[intro()]}));f.sdk.isEligibleForIntroOfferIOS=()=>pending.promise;
 const work=createAppleStorePlanLookup({sdk:f.sdk})({products,isCurrent:()=>current});await new Promise(r=>setImmediate(r));current=false;pending.resolve(true);await assert.rejects(work);
 assert.equal(f.events.at(-1),'end');
 const g=fixture();g.sdk.endConnection=async()=>false;const lookup=createAppleStorePlanLookup({sdk:g.sdk});await assert.rejects(lookup({products}),{code:'apple_plans_restart'});await assert.rejects(lookup({products}),{code:'apple_plans_restart'});
});

test('iPhone UI renders complete prices and commitments only after deliberate action with no purchase control',async()=>{
 const rows=store();rows[1].pricingTermsIOS=[commitment()];let count=0;
 const ui=listingInterviewHost({onLoad:async()=>{count++;return {state:'ready',plans:projectAppleStorePlans(products,rows)};}},{factory:createApplePlansCard});
 assert.equal(count,0);await ui.button('Review App Store plans').props.onPress();ui.render();
 assert.match(ui.text,/\$49.00.*billed every month/);assert.match(ui.text,/Commitment: \$588.00.*over 1 year/);assert.match(ui.text,/does not start a purchase/);
 assert.equal(ui.nodes.filter(n=>n.type==='Pressable').length,1);ui.unmount();
});

test('Apple price UI suppresses disabled, replaced and unmounted callbacks and late results',async()=>{
 for(const action of ['replace','disabled','unmount']){
  const pending=wait();let calls=0;const ui=listingInterviewHost({onLoad:()=>{calls++;return pending.promise;}},{factory:createApplePlansCard});
  const press=ui.button('Review App Store plans').props.onPress,work=press();await press();assert.equal(calls,1);
  if(action==='replace')ui.render({onLoad:async()=>({state:'has_access'})});else if(action==='disabled')ui.render({disabled:true});else ui.unmount();
  const changes=ui.updates.length;pending.resolve({state:'ready',plans:projectAppleStorePlans(products,store())});await work;await press();assert.equal(calls,1);assert.equal(ui.updates.length,changes);
  if(action!=='unmount')ui.unmount();
 }
});

test('iPhone root uses owned discovery v1 and lazy pinned SDK; no purchase or external browser in the new adapters',()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8'),bridge=readFileSync(new URL('../src/billing/apple-store-native.mjs',import.meta.url),'utf8');
 assert.match(app,/Platform.OS === 'ios' && <NativeApplePlansCard key=\{workspace.account.userId\}/);assert.match(app,/onLoadApplePlans=\{loadMyApplePlans\}/);
 assert.match(app,/loadApplePlanOptions\(\{isCurrent:current/);assert.match(bridge,/await import\('expo-iap'\)/);
 assert.doesNotMatch(bridge,/requestPurchase|finishTransaction|Linking|openURL|restorePurchases/);
});
