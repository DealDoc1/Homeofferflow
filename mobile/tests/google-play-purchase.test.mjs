import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createGooglePlayPurchaseSession} from '../src/billing/google-play-purchase.mjs';
import {createGooglePlayPlanLookup} from '../src/billing/google-play-plans.mjs';
import {startGooglePurchase} from '../src/api/google-purchase-start.mjs';
import {confirmGooglePurchase} from '../src/api/google-purchase-confirmation.mjs';

const userId='cccccccc-cccc-4ccc-8ccc-cccccccccccc',account='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const intent='ffffffff-ffff-4fff-8fff-ffffffffffff',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const products=['monthly','annual'].map(billing=>({plan:'agent',billing,productId:'hof.subscription',basePlanId:billing}));
const defer=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const turn=()=>new Promise(done=>setImmediate(done));
const price=(billing)=>({formattedPrice:billing==='monthly'?'$49.00':'$499.00',priceCurrencyCode:'USD',priceAmountMicros:'49000000',
 billingPeriod:billing==='monthly'?'P1M':'P1Y',billingCycleCount:0,recurrenceMode:1});
const rows=()=>[{id:'hof.subscription',platform:'android',type:'subs',productStatusAndroid:'ok',displayPrice:'WRONG PRODUCT PRICE',
 subscriptionOffers:products.map(p=>({id:p.billing,basePlanIdAndroid:p.basePlanId,offerTokenAndroid:'PRIVATE_TOKEN_'+p.billing,
  pricingPhasesAndroid:{pricingPhaseList:[price(p.billing)]}}))}];
const context=(plan,change={})=>{
 const now=Date.now();return {nativeGoogleStartVersion:1,userId,intentId:intent,requestHash:'a'.repeat(64),environment:'Production',...plan,
 createdAt:new Date(now).toISOString(),expiresAt:new Date(now+86400000).toISOString(),launchState:'ready',purchaseStarted:false,appAccountToken:account,...change};
};
const receipt=(change={})=>({store:'google',storeId:'play',productId:'hof.subscription',currentPlanId:'monthly',
 obfuscatedAccountIdAndroid:account,packageNameAndroid:'com.homeofferflow.agent',purchaseState:'purchased',quantity:1,
 transactionDate:Date.now(),purchaseToken:'fictional.private/token+only_123456789',...change});
function fixture(t,changes={}){
 const events=[],confirmations=[],starts=[],subscriptions=[];let update,error,current=true;
 const sdk={
  purchaseUpdatedListener:fn=>{events.push('listen-update');update=fn;const subscription={remove:()=>events.push('remove-update')};subscriptions.push(subscription);return subscription;},
  purchaseErrorListener:fn=>{events.push('listen-error');error=fn;const subscription={remove:()=>events.push('remove-error')};subscriptions.push(subscription);return subscription;},
  initConnection:async()=>{events.push('connect');return true;},
  fetchProducts:async value=>{events.push({fetch:value});return rows();},
  endConnection:async()=>{events.push('end');return true;},
  requestPurchase:async value=>{events.push({purchase:value});return null;},
 };
 const adapters={sdk,userId,isCurrent:()=>current,loadOptions:async()=>({decision:'eligible',productsConfigured:true,products}),
  start:async value=>{starts.push(value);return context(value.plan);},
  confirm:async value=>{confirmations.push(value);return {environment:'Production',purchaseStarted:false,confirmationState:'completed'};},
  refresh:async()=>{events.push('refresh');},...changes};
 const session=createGooglePlayPurchaseSession(adapters);
 t.after(()=>session.dispose());
 return {session,sdk,events,starts,confirmations,subscriptions,adapters,update:value=>update(value),error:value=>error(value),
  setCurrent:value=>current=value,
  prepare:()=>session.prepare(),buy:()=>session.purchase({choiceId:'monthly:0',confirmed:true})};
}

test('nothing connects before deliberate preparation; listeners precede connection and complete prices hide tokens',async t=>{
 const f=fixture(t);assert.deepEqual(f.events,[]);
 assert.equal(await f.prepare(),true);const value=f.session.getSnapshot();
 assert.equal(value.phase,'ready');assert.equal(value.choices.length,2);
 assert.deepEqual(f.events.slice(0,3),['listen-update','listen-error','connect']);
 assert.deepEqual(f.events[3],{fetch:{skus:['hof.subscription'],type:'subs'}});
 assert.equal(value.choices[0].phases[0].price,'$49.00');
 assert.doesNotMatch(JSON.stringify(value),/PRIVATE|offerToken|productId|basePlanId|WRONG/);
 value.choices[0].phases[0].price='TAMPERED';assert.equal(f.session.getSnapshot().choices[0].phases[0].price,'$49.00');
});

test('one reviewed offer and opaque owned account reach the SDK; duplicate taps/callbacks share one attempt',async t=>{
 const f=fixture(t);await f.prepare();const first=f.buy();assert.equal(f.buy(),first);await turn();
 assert.equal(f.starts.length,1);assert.deepEqual(f.starts[0].plan,{billing:'monthly',productId:'hof.subscription',basePlanId:'monthly'});
 const purchases=f.events.filter(value=>value.purchase);assert.equal(purchases.length,1);
 assert.deepEqual(purchases[0].purchase,{type:'subs',request:{google:{skus:['hof.subscription'],obfuscatedAccountId:account,
  subscriptionOffers:[{sku:'hof.subscription',offerToken:'PRIVATE_TOKEN_monthly'}]}}});
 f.update(receipt());f.update(receipt());assert.equal(await first,true);await f.session.dispose();
 assert.equal(f.confirmations.length,1);assert.equal(f.confirmations[0].intentId,intent);
 assert.equal(f.confirmations[0].requestHash,'a'.repeat(64));assert.equal(f.session.getSnapshot().phase,'completed');
 assert.equal(f.events.filter(value=>value==='refresh').length,1);assert.equal(f.events.filter(value=>value==='end').length,1);
 assert.doesNotMatch(JSON.stringify(f.session.getSnapshot()),/PRIVATE|fictional.private|appAccountToken|requestHash/);
});

test('a resolved dispatch return is not a receipt or evidence of paid access',async t=>{
 const f=fixture(t);f.sdk.requestPurchase=async value=>{f.events.push({purchase:value});return receipt();};
 await f.prepare();const purchase=f.buy();await turn();
 assert.equal(f.session.getSnapshot().phase,'store');assert.equal(f.confirmations.length,0);
 f.error({code:'user-cancelled',message:'PRIVATE'});assert.equal(await purchase,false);
 assert.equal(f.session.getSnapshot().phase,'recovery_required');assert.match(f.session.getSnapshot().message,/canceled/);
});

test('two distinct offers retain all intro phases and launch only the deliberately selected token',async t=>{
 const f=fixture(t);f.sdk.fetchProducts=async()=>{
  const value=rows(),trial={...value[0].subscriptionOffers[0],id:'trial',offerTokenAndroid:'PRIVATE_TRIAL',
   pricingPhasesAndroid:{pricingPhaseList:[{...price('monthly'),formattedPrice:'$0.00',priceAmountMicros:'0',billingPeriod:'P1W',recurrenceMode:2,billingCycleCount:1},price('monthly')]}};
  value[0].subscriptionOffers.push(trial);return value;
 };
 await f.prepare();const choices=f.session.getSnapshot().choices;
 assert.equal(choices.length,3);assert.equal(choices.find(c=>c.choiceId==='monthly:1').phases.length,2);
 const purchase=f.session.purchase({choiceId:'monthly:1',confirmed:true});await turn();
 assert.equal(f.events.find(e=>e.purchase).purchase.request.google.subscriptionOffers[0].offerToken,'PRIVATE_TRIAL');
 f.update(receipt());assert.equal(await purchase,true);
});

test('incomplete duplicate and ambiguous offer tokens cannot prepare a purchase',async t=>{
 for(const mutation of [value=>value[0].subscriptionOffers[0].offerTokenAndroid='',
  value=>value[0].subscriptionOffers[1].offerTokenAndroid=value[0].subscriptionOffers[0].offerTokenAndroid,
  value=>value[0].subscriptionOffers[0].installmentPlanDetailsAndroid={}]){
  const f=fixture(t);f.sdk.fetchProducts=async()=>{const value=rows();mutation(value);return value;};
  assert.equal(await f.prepare(),false);await f.session.dispose();assert.equal(f.starts.length,0);
 }
});

test('current access pending checkout and uncertain billing skip the SDK entirely',async t=>{
 for(const decision of ['has_access','checkout_pending','billing_recovery_required']){
  const f=fixture(t,{loadOptions:async()=>({decision})});assert.equal(await f.prepare(),false);
  assert.equal(f.session.getSnapshot().phase,decision);assert.deepEqual(f.events,[]);
 }
});

test('wrong or unconfirmed choices cannot consume a server start',async t=>{
 const f=fixture(t);await f.prepare();
 for(const value of [{choiceId:'forged',confirmed:true},{choiceId:'monthly:0',confirmed:false},{choiceId:'monthly:0',confirmed:1}])await assert.rejects(f.session.purchase(value));
 assert.equal(f.starts.length,0);assert.equal(f.events.filter(e=>e.purchase).length,0);
});

test('lost server start response requires recovery and never dispatches SDK billing',async t=>{
 const f=fixture(t,{start:async()=>{throw Error('PRIVATE_SERVER_DETAIL');}});await f.prepare();
 assert.equal(await f.buy(),false);assert.equal(f.session.getSnapshot().canRecover,true);
 assert.equal(f.session.getSnapshot().phase,'recovery_required');assert.equal(f.events.filter(e=>e.purchase).length,0);
 assert.doesNotMatch(f.session.getSnapshot().message,/PRIVATE/);
});

test('replayed server start returns recovery without relaunch',async t=>{
 const f=fixture(t,{start:async value=>{const result=context(value.plan,{launchState:'recovery_required'});delete result.appAccountToken;return result;}});
 await f.prepare();assert.equal(await f.buy(),false);assert.equal(f.events.filter(e=>e.purchase).length,0);
});

test('wrong server account scope or plan cannot launch the purchase',async t=>{
 for(const change of [{userId:other},{basePlanId:'annual'},{purchaseStarted:true},{appAccountToken:'bad'}]){
  const f=fixture(t,{start:async value=>context(value.plan,change)});await f.prepare();assert.equal(await f.buy(),false);
  assert.equal(f.events.filter(e=>e.purchase).length,0);assert.equal(f.session.getSnapshot().canRecover,true);
 }
});

test('foreign product account base plan package and store callbacks do not consume confirmation',async t=>{
 const f=fixture(t);await f.prepare();const purchase=f.buy();await turn();
 for(const change of [{store:'apple'},{storeId:'amazon'},{productId:'other'},
  {currentPlanId:'annual'},{packageNameAndroid:'foreign.package'},{obfuscatedAccountIdAndroid:other}])f.update(receipt(change));
 await turn();assert.equal(f.confirmations.length,0);assert.equal(f.session.getSnapshot().phase,'store');
 f.update(receipt());assert.equal(await purchase,true);
});

test('stale suspended malformed and pending-change matching callbacks require recovery',async t=>{
 for(const change of [{transactionDate:0},{transactionDate:Date.now()+10000},{quantity:2},
  {purchaseState:'unknown'},{isSuspendedAndroid:true},{pendingPurchaseUpdateAndroid:{}}]){
  const f=fixture(t);await f.prepare();const purchase=f.buy();await turn();f.update(receipt(change));
  assert.equal(await purchase,false);assert.equal(f.confirmations.length,0);assert.equal(f.session.getSnapshot().canRecover,true);
 }
});

test('pending receipt is verified once and never reported as completed paid access',async t=>{
 const f=fixture(t,{confirm:async()=>({environment:'Production',purchaseStarted:false,confirmationState:'pending'})});
 await f.prepare();const purchase=f.buy();await turn();f.update(receipt({purchaseState:'pending'}));
 assert.equal(await purchase,false);assert.equal(f.session.getSnapshot().phase,'pending');assert.equal(f.session.getSnapshot().canRecover,true);
});

test('pending without a receipt token remains pending without local acknowledgement',async t=>{
 const f=fixture(t);await f.prepare();const purchase=f.buy();await turn();f.update(receipt({purchaseState:'pending',purchaseToken:null}));
 assert.equal(await purchase,false);assert.equal(f.confirmations.length,0);assert.equal(f.session.getSnapshot().phase,'pending');
});

test('Sandbox completion refreshes shared access and clearly remains a test purchase',async t=>{
 const f=fixture(t,{start:async value=>context(value.plan,{environment:'Sandbox'}),
  confirm:async()=>({environment:'Sandbox',purchaseStarted:false,confirmationState:'completed'})});
 await f.prepare();const purchase=f.buy();await turn();f.update(receipt());assert.equal(await purchase,true);
 assert.match(f.session.getSnapshot().message,/Test purchase checked.*access is unchanged/);assert.equal(f.events.filter(e=>e==='refresh').length,1);
});

test('lost confirmation cannot replay or report purchase success',async t=>{
 const f=fixture(t,{confirm:async value=>{f.confirmations.push(value);throw Error('PRIVATE_RECEIPT');}});
 await f.prepare();const purchase=f.buy();await turn();f.update(receipt());f.update(receipt());assert.equal(await purchase,false);
 assert.equal(f.confirmations.length,1);assert.equal(f.session.getSnapshot().phase,'recovery_required');
 assert.doesNotMatch(f.session.getSnapshot().message,/PRIVATE/);
});

test('late cancellation after receipt does not override authoritative confirmation',async t=>{
 const pending=defer(),f=fixture(t,{confirm:()=>pending.promise});await f.prepare();const purchase=f.buy();await turn();
 f.update(receipt());f.error({code:'user-cancelled'});await turn();assert.equal(f.session.getSnapshot().phase,'confirming');
 pending.resolve({environment:'Production',purchaseStarted:false,confirmationState:'completed'});assert.equal(await purchase,true);
});

test('an existing store event during preparation prevents any new server start',async t=>{
 const f=fixture(t);f.sdk.initConnection=async()=>{f.update(receipt());return true;};
 assert.equal(await f.prepare(),false);assert.equal(f.session.getSnapshot().phase,'recovery_required');assert.equal(f.starts.length,0);
});

test('account replacement during server start prevents the SDK call and resolves the attempt',async t=>{
 const pending=defer(),f=fixture(t,{start:()=>pending.promise});await f.prepare();const purchase=f.buy();await turn();
 f.setCurrent(false);pending.resolve(context({billing:'monthly',productId:'hof.subscription',basePlanId:'monthly'}));
 assert.equal(await purchase,false);assert.equal(f.events.filter(e=>e.purchase).length,0);
});

test('account replacement before a receipt prevents confirmation and refresh',async t=>{
 const f=fixture(t);await f.prepare();const purchase=f.buy();await turn();f.setCurrent(false);f.update(receipt());
 await f.session.dispose();assert.equal(await purchase,false);assert.equal(f.confirmations.length,0);assert.equal(f.events.includes('refresh'),false);
});

test('metadata inspection cannot overlap a live purchase connection',async t=>{
 const f=fixture(t);await f.prepare();const lookup=createGooglePlayPlanLookup({sdk:f.sdk});
 await assert.rejects(lookup({products}),error=>error.code==='google_plans_busy');
 await f.session.dispose();assert.equal((await lookup({products})).length,2);
});

test('second session cannot connect until noncancellable request dispatch settles',async t=>{
 const pending=defer(),f=fixture(t);f.sdk.requestPurchase=()=>pending.promise;
 await f.prepare();const purchase=f.buy();await turn();f.error({code:'user-cancelled'});assert.equal(await purchase,false);
 const lookup=createGooglePlayPlanLookup({sdk:f.sdk});await assert.rejects(lookup({products}),error=>error.code==='google_plans_busy');
 assert.equal(f.events.includes('end'),false);pending.resolve(null);await f.session.dispose();
 assert.equal((await lookup({products})).length,2);
});

test('failed disconnect poisons the shared lane without changing a completed receipt to failure',async t=>{
 const f=fixture(t);f.sdk.endConnection=async()=>false;await f.prepare();const purchase=f.buy();await turn();f.update(receipt());
 assert.equal(await purchase,true);await f.session.dispose();assert.equal(f.session.getSnapshot().phase,'completed');
 assert.equal(f.session.getSnapshot().restartRequired,true);
 await assert.rejects(createGooglePlayPlanLookup({sdk:f.sdk})({products}),error=>error.code==='google_plans_restart');
});

test('listener setup failure removes its successful subscription and does not connect',async t=>{
 const f=fixture(t);f.sdk.purchaseErrorListener=()=>{throw Error('PRIVATE');};assert.equal(await f.prepare(),false);await f.session.dispose();
 assert.deepEqual(f.events,['listen-update','remove-update']);assert.equal(f.starts.length,0);
});

test('prepare timeout retains lane until noncancellable setup and disconnect finish',async t=>{
 const pending=defer(),f=fixture(t,{prepareTimeoutMs:10});f.sdk.initConnection=()=>pending.promise;
 const preparation=f.prepare();await new Promise(done=>setTimeout(done,25));assert.equal(f.session.getSnapshot().phase,'unavailable');
 await assert.rejects(createGooglePlayPlanLookup({sdk:f.sdk})({products}),error=>error.code==='google_plans_busy');
 pending.resolve(true);assert.equal(await preparation,false);await f.session.dispose();
 assert.equal((await createGooglePlayPlanLookup({sdk:f.sdk})({products})).length,2);
});

test('store timeout never relaunches or treats a late callback as successful',async t=>{
 const f=fixture(t,{purchaseTimeoutMs:10});await f.prepare();assert.equal(await f.buy(),false);
 f.update(receipt());await turn();assert.equal(f.confirmations.length,0);assert.equal(f.session.getSnapshot().phase,'recovery_required');
 assert.equal(f.events.filter(e=>e.purchase).length,1);
});

test('choice expiry clears private offers and refuses purchase before any server write',async t=>{
 const f=fixture(t,{choiceTimeoutMs:10});await f.prepare();await new Promise(done=>setTimeout(done,25));
 assert.equal(f.session.getSnapshot().phase,'unavailable');await assert.rejects(f.buy());assert.equal(f.starts.length,0);
});

test('confirmation timeout suppresses late refresh and preserves recovery',async t=>{
 const pending=defer(),f=fixture(t,{confirmationTimeoutMs:10,confirm:()=>pending.promise});await f.prepare();
 const purchase=f.buy();await turn();f.update(receipt());assert.equal(await purchase,false);
 pending.resolve({environment:'Production',purchaseStarted:false,confirmationState:'completed'});await turn();
 assert.equal(f.events.includes('refresh'),false);assert.equal(f.session.getSnapshot().phase,'recovery_required');
});

test('disposal during confirmation suppresses late updates and refresh',async t=>{
 const pending=defer(),f=fixture(t,{confirm:()=>pending.promise});await f.prepare();const purchase=f.buy();await turn();f.update(receipt());
 await turn();await f.session.dispose();assert.equal(await purchase,false);
 pending.resolve({environment:'Production',purchaseStarted:false,confirmationState:'completed'});await turn();assert.equal(f.events.includes('refresh'),false);
});

test('actual start fingerprint crosses SDK receipt callbacks into server Auth RSA AES acknowledgement and completion fixtures',async t=>{
 const bridge=fileURLToPath(new URL('./helpers/google-store-purchase-bridge.py',import.meta.url));
 const history=[],client={auth:{getSession:async()=>({data:{session:{user:{id:userId},access_token:'fictional-user'}}})}};
 const fetchImpl=async(url,request)=>{
  const parsed=new URL(url),response=JSON.parse(execFileSync('python3',[bridge],{encoding:'utf8',
   env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},input:JSON.stringify({method:request.method,
    path:parsed.pathname+parsed.search,authorization:request.headers.Authorization,body:request.body})}));
  history.push({request:JSON.parse(request.body),...response});return Response.json(response.payload,{status:response.status});
 };
 const configured=products.map(p=>({...p,productId:'hof.google.'+p.billing}));
 const f=fixture(t,{loadOptions:async()=>({decision:'eligible',productsConfigured:true,products:configured}),
  start:options=>startGooglePurchase(client,userId,{...options,fetchImpl}),
  confirm:options=>confirmGooglePurchase(client,userId,{...options,fetchImpl})});
 f.sdk.fetchProducts=async()=>configured.map((p,index)=>({...rows()[0],id:p.productId,subscriptionOffers:[rows()[0].subscriptionOffers[index]]}));
 await f.prepare();const purchase=f.buy();await turn();f.update(receipt({productId:'hof.google.monthly'}));
 assert.equal(await purchase,true);assert.equal(history.length,2);
 assert.equal(history[0].status,200);assert.equal(history[0].providerCalls,0);
 assert.equal(history[1].status,200);assert.equal(history[1].providerCalls,6);assert.equal(history[1].providerAcknowledgements,1);
 assert.equal(history[1].request.requestHash,history[0].payload.requestHash);
 assert.notEqual(history[1].request.requestHash,'a'.repeat(64));
 assert.equal(history[1].payload.subscription.status,'active');assert.equal(f.events.filter(e=>e==='refresh').length,1);
});

test('prepare settles on timeout even if owned discovery never responds',async t=>{
 const pending=defer(),f=fixture(t,{loadOptions:()=>pending.promise,prepareTimeoutMs:10});
 assert.equal(await f.prepare(),false);assert.equal(f.session.getSnapshot().phase,'unavailable');assert.deepEqual(f.events,[]);
 pending.resolve({decision:'eligible',productsConfigured:true,products});await turn();assert.deepEqual(f.events,[]);
});

test('synchronous disposal by a screen subscriber cannot leave preparation or purchase promises pending',async t=>{
 const f=fixture(t);f.session.subscribe(value=>{if(value.phase==='loading')void f.session.dispose();});
 assert.equal(await f.prepare(),false);assert.deepEqual(f.events,[]);
 const g=fixture(t);await g.prepare();g.session.subscribe(value=>{if(value.phase==='starting')void g.session.dispose();});
 assert.equal(await g.buy(),false);assert.equal(g.starts.length,0);
});

test('synchronous replay while adding the listener is removed before any connection',async t=>{
 const f=fixture(t);f.sdk.purchaseUpdatedListener=fn=>{fn(receipt());return {remove:()=>f.events.push('removed-sync')};};
 assert.equal(await f.prepare(),false);await f.session.dispose();assert.deepEqual(f.events,['removed-sync']);
 assert.equal(f.session.getSnapshot().phase,'recovery_required');
});

test('unknown listener removal poisons the SDK lane rather than allowing another connection',async t=>{
 const f=fixture(t);f.sdk.purchaseErrorListener=()=>undefined;assert.equal(await f.prepare(),false);await f.session.dispose();
 await assert.rejects(createGooglePlayPlanLookup({sdk:f.sdk})({products}),error=>error.code==='google_plans_restart');
});

test('environment mismatch during confirmation cannot produce success or refresh',async t=>{
 const f=fixture(t,{confirm:async()=>({environment:'Sandbox',purchaseStarted:false,confirmationState:'completed'})});
 await f.prepare();const purchase=f.buy();await turn();f.update(receipt());assert.equal(await purchase,false);
 assert.equal(f.events.includes('refresh'),false);assert.equal(f.session.getSnapshot().phase,'recovery_required');
});

test('a server response after reviewed choices expire never opens the store',async t=>{
 const pending=defer(),f=fixture(t,{choiceTimeoutMs:10,start:()=>pending.promise});await f.prepare();
 const purchase=f.buy();await new Promise(done=>setTimeout(done,25));
 pending.resolve(context({billing:'monthly',productId:'hof.subscription',basePlanId:'monthly'}));
 assert.equal(await purchase,false);assert.equal(f.events.filter(e=>e.purchase).length,0);
});
