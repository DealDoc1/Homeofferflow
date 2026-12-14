import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn,execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {createAppleStorePurchaseSession} from '../src/billing/apple-store-purchase.mjs';
import {createAppleStorePlanLookup} from '../src/billing/apple-store-plans.mjs';
import {startApplePurchase} from '../src/api/apple-purchase-start.mjs';
import {confirmApplePurchase} from '../src/api/apple-purchase-confirmation.mjs';

const userId='cccccccc-cccc-4ccc-8ccc-cccccccccccc',account='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const intent='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',transaction='20000000000000000',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const products=['monthly','annual'].map(billing=>({plan:'agent',billing,productId:'fictional.agent.'+billing}));
const signed='fictional.transaction.signature';
const turn=()=>new Promise(done=>setImmediate(done));
const defer=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const store=()=>products.map(p=>({id:p.productId,platform:'ios',type:'subs',typeIOS:'auto-renewable-subscription',
 displayPrice:p.billing==='monthly'?'$49.00':'$499.00',price:p.billing==='monthly'?49:499,currency:'USD',
 subscriptionPeriodNumberIOS:'1',subscriptionPeriodUnitIOS:p.billing==='monthly'?'month':'year',subscriptionGroupIdIOS:'fixture-group',
 subscriptionOffers:[],jsonRepresentationIOS:'PRIVATE'}));
const context=(plan,change={})=>{
 const now=Date.now();return {nativeAppleStartVersion:1,userId,intentId:intent,requestHash:'c'.repeat(64),environment:'Sandbox',...plan,
 createdAt:new Date(now).toISOString(),expiresAt:new Date(now+86400000).toISOString(),launchState:'ready',purchaseStarted:false,appAccountToken:account,...change};
};
const confirmed=(change={})=>({intentId:intent,environment:'Sandbox',state:'active',confirmationState:'completed',purchaseStarted:false,
 receiptTransactionId:transaction,verifiedAt:new Date().toISOString(),subscription:null,...change});
const receipt=(change={})=>({id:transaction,transactionId:transaction,productId:products[0].productId,store:'apple',storeId:'apple',
 purchaseState:'purchased',quantity:1,isAutoRenewing:true,transactionDate:Date.now(),purchaseToken:signed,
 appAccountToken:account,appBundleIdIOS:'com.homeofferflow.agent',environmentIOS:'Sandbox',...change});
const intro=()=>({id:'intro',type:'introductory',displayPrice:'$0.00',price:0,currency:'USD',paymentMode:'free-trial',period:{unit:'week',value:1},periodCount:1});
const commitment=type=>({billingPlanType:type,billingDisplayPrice:type==='monthly'?'$49.00':'$588.00',billingPrice:type==='monthly'?49:588,
 billingPeriod:{unit:type==='monthly'?'month':'year',value:1},commitmentInfo:{displayPrice:'$588.00',price:588,period:{unit:'year',value:1}}});
function fixture(t,changes={}){
 const events=[],starts=[],confirmations=[];let update,error,current=true;
 const sdk={purchaseUpdatedListener:fn=>{events.push('listen-update');update=fn;return {remove:()=>events.push('remove-update')};},
  purchaseErrorListener:fn=>{events.push('listen-error');error=fn;return {remove:()=>events.push('remove-error')};},
  initConnection:async()=>{events.push('connect');return true;},fetchProducts:async request=>{events.push({fetch:request});return store();},
  endConnection:async()=>{events.push('end');return true;},requestPurchase:async request=>{events.push({purchase:request});return null;},
  finishTransaction:async request=>{events.push({finish:request});},getTransactionJwsIOS:async sku=>{events.push({jws:sku});return signed;},
  isEligibleForIntroOfferIOS:async group=>{events.push({group});return true;}};
 const adapters={sdk,userId,isCurrent:()=>current,loadOptions:async()=>({decision:'eligible',productsConfigured:true,products}),
  start:async request=>{starts.push(request);return context(request.plan);},
  confirm:async request=>{confirmations.push(request);events.push('confirm');return confirmed();},
  refresh:async()=>{events.push('refresh');},...changes};
 const session=createAppleStorePurchaseSession(adapters);t.after(()=>session.dispose());
 return {sdk,session,events,starts,confirmations,prepare:()=>session.prepare(),buy:(choiceId='monthly:0')=>session.purchase({choiceId,confirmed:true}),
  update:value=>update(value),error:value=>error(value),setCurrent:value=>current=value};
}

test('nothing connects on construction; deliberate preparation installs listeners and projects only reviewed public prices',async t=>{
 const f=fixture(t);assert.deepEqual(f.events,[]);assert.equal(await f.prepare(),true);
 assert.deepEqual(f.events.slice(0,3),['listen-update','listen-error','connect']);
 assert.deepEqual(f.events[3],{fetch:{skus:products.map(p=>p.productId),type:'subs'}});
 const value=f.session.getSnapshot();assert.equal(value.choices.length,2);assert.equal(value.choices[0].phases[0].price,'$49.00');
 assert.doesNotMatch(JSON.stringify(value),/PRIVATE|productId|appAccountToken|transactionId/);
 value.choices[0].phases[0].price='TAMPERED';assert.equal(f.session.getSnapshot().choices[0].phases[0].price,'$49.00');
});

test('one explicit owned StoreKit request disables automatic finish and only verified exact receipt finishes after refresh',async t=>{
 const f=fixture(t);await f.prepare();const buying=f.buy();assert.equal(f.buy(),buying);await turn();
 assert.equal(f.starts.length,1);assert.deepEqual(f.events.find(e=>e.purchase).purchase,{type:'subs',request:{apple:{sku:products[0].productId,
  quantity:1,appAccountToken:account,andDangerouslyFinishTransactionAutomatically:false}}});
 const event=receipt();f.update(event);f.update(event);event.transactionId='999';event.productId='changed';assert.equal(await buying,true);
 assert.equal(f.confirmations.length,1);assert.equal(f.confirmations[0].intentId,intent);assert.equal(f.confirmations[0].signedTransaction,signed);
 const finished=f.events.find(e=>e.finish).finish;assert.equal(finished.isConsumable,false);assert.equal(finished.purchase.transactionId,transaction);
 assert.equal(finished.purchase.productId,products[0].productId);assert.equal(f.events.filter(e=>e.finish).length,1);
 assert.ok(f.events.indexOf('confirm')<f.events.indexOf('refresh'));assert.ok(f.events.indexOf('refresh')<f.events.indexOf(f.events.find(e=>e.finish)));
 assert.equal(f.session.getSnapshot().phase,'completed');assert.match(f.session.getSnapshot().message,/Test purchase checked.*unchanged/);
});

test('requestPurchase return data never substitutes for a callback receipt',async t=>{
 const f=fixture(t);f.sdk.requestPurchase=async()=>receipt();await f.prepare();const buying=f.buy();await turn();
 assert.equal(f.confirmations.length,0);assert.equal(f.session.getSnapshot().phase,'store');f.error({code:'user-cancelled',message:'PRIVATE'});
 assert.equal(await buying,false);assert.equal(f.session.getSnapshot().phase,'recovery_required');assert.equal(f.events.some(e=>e.finish),false);
});

test('annual commitment choices retain full totals and bind the selected billingPlanType',async t=>{
 const f=fixture(t,{supportsBillingPlans:true});f.sdk.fetchProducts=async()=>{const value=store();value[1].pricingTermsIOS=[commitment('monthly'),commitment('up-front')];return value;};
 await f.prepare();const choices=f.session.getSnapshot().choices;assert.equal(choices.length,3);
 assert.equal(choices.find(c=>c.choiceId==='annual:0').commitment.price,'$588.00');
 const buying=f.buy('annual:0');await turn();assert.equal(f.events.find(e=>e.purchase).purchase.request.apple.billingPlanType,'monthly');
 f.update(receipt({productId:products[1].productId,billingPlanTypeIOS:'monthly',commitmentInfoIOS:{commitmentPrice:588}}));
 assert.equal(await buying,true);
});

test('unsupported commitment runtime never silently purchases the default annual plan',async t=>{
 const f=fixture(t);f.sdk.fetchProducts=async()=>{const value=store();value[1].pricingTermsIOS=[commitment('monthly')];return value;};
 await f.prepare();assert.equal(f.session.getSnapshot().choices.length,1);await assert.rejects(f.buy('annual:0'));assert.equal(f.starts.length,0);
});

test('known introductory eligibility preserves full phases and is rechecked before reserving',async t=>{
 const f=fixture(t);f.sdk.fetchProducts=async()=>store().map(row=>({...row,subscriptionOffers:[intro()]}));
 await f.prepare();assert.equal(f.session.getSnapshot().choices[0].phases.length,2);assert.equal(f.events.filter(e=>e.group).length,1);
 const buying=f.buy();await turn();assert.equal(f.events.filter(e=>e.group).length,2);f.update(receipt());assert.equal(await buying,true);
});

test('unknown or changed intro eligibility cannot consume a start or fall back to guessed terms',async t=>{
 const f=fixture(t);f.sdk.fetchProducts=async()=>store().map(row=>({...row,subscriptionOffers:[intro()]}));f.sdk.isEligibleForIntroOfferIOS=async()=>undefined;
 assert.equal(await f.prepare(),false);assert.equal(f.starts.length,0);
 const g=fixture(t);g.sdk.fetchProducts=async()=>store().map(row=>({...row,subscriptionOffers:[intro()]}));await g.prepare();
 g.sdk.isEligibleForIntroOfferIOS=async()=>false;assert.equal(await g.buy(),false);assert.equal(g.starts.length,0);assert.equal(g.events.some(e=>e.purchase),false);
});

test('current/free access pending checkout and uncertain billing avoid the native connection',async t=>{
 for(const decision of ['has_access','checkout_pending','billing_recovery_required']){
  const f=fixture(t,{loadOptions:async()=>({decision})});assert.equal(await f.prepare(),false);assert.deepEqual(f.events,[]);
 }
});

test('wrong unconfirmed or expired choices cannot start billing',async t=>{
 const f=fixture(t);await f.prepare();await assert.rejects(f.session.purchase({choiceId:'monthly:0',confirmed:false}));await assert.rejects(f.buy('forged'));
 assert.equal(f.starts.length,0);
 const g=fixture(t,{choiceTimeoutMs:10});await g.prepare();await new Promise(done=>setTimeout(done,25));await assert.rejects(g.buy());assert.equal(g.starts.length,0);
});

test('lost replayed or foreign start replies never dispatch StoreKit',async t=>{
 for(const start of [async()=>{throw Error('PRIVATE');},async request=>{const value=context(request.plan,{launchState:'recovery_required'});delete value.appAccountToken;return value;},
  async request=>context(request.plan,{userId:other}),async request=>context(request.plan,{productId:'foreign'})]){
  const f=fixture(t,{start});await f.prepare();assert.equal(await f.buy(),false);assert.equal(f.events.some(e=>e.purchase),false);assert.equal(f.session.getSnapshot().canRecover,true);
 }
});

test('foreign store product owner bundle environment and plan callbacks do not consume verification',async t=>{
 const f=fixture(t);await f.prepare();const buying=f.buy();await turn();
 for(const change of [{store:'google'},{storeId:'play'},{productId:'foreign'},{appAccountToken:other},{appBundleIdIOS:'foreign'},
  {environmentIOS:'Production'},{currentPlanId:'foreign'}])f.update(receipt(change));
 await turn();assert.equal(f.confirmations.length,0);f.update(receipt());assert.equal(await buying,true);
});

test('mismatched quantity ID revocation bundle commitment and stale evidence requires recovery',async t=>{
 for(const change of [{quantity:2},{id:'different'},{transactionId:'bad'},{revocationDateIOS:Date.now()},{isUpgradedIOS:true},
  {bundleProductIdIOS:'bundle'},{transactionDate:0},{transactionDate:Date.now()+10000},{billingPlanTypeIOS:'monthly'}]){
  const f=fixture(t);await f.prepare();const buying=f.buy();await turn();f.update(receipt(change));
  assert.equal(await buying,false);assert.equal(f.confirmations.length,0);assert.equal(f.events.some(e=>e.finish),false);
 }
});

test('pending StoreKit approval never verifies or finishes an unpaid transaction',async t=>{
 const f=fixture(t);await f.prepare();const buying=f.buy();await turn();f.update(receipt({purchaseState:'pending',purchaseToken:null}));
 assert.equal(await buying,false);assert.equal(f.session.getSnapshot().phase,'pending');assert.equal(f.confirmations.length,0);assert.equal(f.events.some(e=>e.finish),false);
});

test('missing callback JWS uses pinned SKU lookup and still requires exact verified receipt ID before finish',async t=>{
 const f=fixture(t);await f.prepare();const buying=f.buy();await turn();f.update(receipt({purchaseToken:null}));assert.equal(await buying,true);
 assert.deepEqual(f.events.find(e=>e.jws),{jws:products[0].productId});assert.equal(f.events.filter(e=>e.finish).length,1);
});

test('malformed JWS cannot trigger confirmation or finishing',async t=>{
 const f=fixture(t);await f.prepare();const buying=f.buy();await turn();f.update(receipt({purchaseToken:'bad'}));
 assert.equal(await buying,false);assert.equal(f.confirmations.length,0);assert.equal(f.events.some(e=>e.finish),false);
});

test('verified different or missing receipt reference preserves account refresh without finishing the wrong item',async t=>{
 for(const receiptTransactionId of [undefined,'30000000000000000']){
  const f=fixture(t,{confirm:async()=>confirmed({receiptTransactionId})});await f.prepare();const buying=f.buy();await turn();f.update(receipt());
  assert.equal(await buying,false);assert.equal(f.session.getSnapshot().phase,'confirmed_unfinished');assert.equal(f.events.includes('refresh'),true);assert.equal(f.events.some(e=>e.finish),false);
 }
});

test('lost confirmation or wrong verified context never refreshes or finishes',async t=>{
 for(const confirm of [async()=>{throw Error('PRIVATE');},async()=>confirmed({intentId:other}),async()=>confirmed({environment:'Production'})]){
  const f=fixture(t,{confirm});await f.prepare();const buying=f.buy();await turn();f.update(receipt());f.update(receipt());
  assert.equal(await buying,false);assert.equal(f.events.includes('refresh'),false);assert.equal(f.events.some(e=>e.finish),false);assert.equal(f.session.getSnapshot().phase,'recovery_required');
 }
});

test('refresh and finish failures after verification are not mislabeled as failed payment and never retry',async t=>{
 const f=fixture(t,{refresh:async()=>{throw Error('PRIVATE');}});await f.prepare();const buying=f.buy();await turn();f.update(receipt());
 assert.equal(await buying,false);assert.equal(f.events.some(e=>e.finish),false);assert.equal(f.session.getSnapshot().phase,'confirmed_unfinished');
 const g=fixture(t);g.sdk.finishTransaction=async request=>{g.events.push({finish:request});throw Error('PRIVATE');};
 await g.prepare();const second=g.buy();await turn();g.update(receipt());g.update(receipt());assert.equal(await second,false);
 assert.equal(g.events.filter(e=>e.finish).length,1);assert.match(g.session.getSnapshot().message,/Purchase confirmed/);assert.doesNotMatch(g.session.getSnapshot().message,/PRIVATE/);
});

test('late cancellation cannot override an already-received authoritative receipt',async t=>{
 const pending=defer(),f=fixture(t,{confirm:()=>pending.promise});await f.prepare();const buying=f.buy();await turn();f.update(receipt());await turn();
 f.error({code:'user-cancelled'});pending.resolve(confirmed());assert.equal(await buying,true);assert.equal(f.events.filter(e=>e.finish).length,1);
});

test('confirmation timeout suppresses late refresh or finish',async t=>{
 const pending=defer(),f=fixture(t,{confirmationTimeoutMs:10,confirm:()=>pending.promise});await f.prepare();const buying=f.buy();await turn();f.update(receipt());
 assert.equal(await buying,false);pending.resolve(confirmed());await turn();assert.equal(f.events.includes('refresh'),false);assert.equal(f.events.some(e=>e.finish),false);
});

test('noncancellable StoreKit finish retains the shared lane through timeout and actual settlement',async t=>{
 const pending=defer(),f=fixture(t,{finishTimeoutMs:10});f.sdk.finishTransaction=request=>{f.events.push({finish:request});return pending.promise;};
 await f.prepare();const buying=f.buy();await turn();f.update(receipt());assert.equal(await buying,false);
 assert.equal(f.session.getSnapshot().phase,'confirmed_unfinished');const lookup=createAppleStorePlanLookup({sdk:f.sdk});
 await assert.rejects(lookup({products}),e=>e.code==='apple_plans_busy');assert.equal(f.events.includes('end'),false);
 pending.resolve();await f.session.dispose();assert.equal((await lookup({products})).length,2);assert.equal(f.session.getSnapshot().phase,'confirmed_unfinished');
});

test('account replacement during confirmation or synchronous finalizing prevents finish',async t=>{
 const pending=defer(),f=fixture(t,{confirm:()=>pending.promise});await f.prepare();const buying=f.buy();await turn();f.update(receipt());await turn();
 f.setCurrent(false);pending.resolve(confirmed());assert.equal(await buying,false);assert.equal(f.events.some(e=>e.finish),false);
 const g=fixture(t);await g.prepare();g.session.subscribe(value=>{if(value.phase==='finalizing')g.setCurrent(false);});
 const second=g.buy();await turn();g.update(receipt());assert.equal(await second,false);assert.equal(g.events.includes('refresh'),false);assert.equal(g.events.some(e=>e.finish),false);
});

test('disposal during a late fallback JWS cannot confirm or finish',async t=>{
 const pending=defer(),f=fixture(t);f.sdk.getTransactionJwsIOS=()=>pending.promise;await f.prepare();const buying=f.buy();await turn();f.update(receipt({purchaseToken:null}));
 await turn();f.setCurrent(false);pending.resolve(signed);assert.equal(await buying,false);assert.equal(f.confirmations.length,0);assert.equal(f.events.some(e=>e.finish),false);
});

test('receipt replay during listener setup prevents a new owned start',async t=>{
 const f=fixture(t);f.sdk.purchaseUpdatedListener=fn=>{fn(receipt());return {remove:()=>f.events.push('removed-sync')};};
 assert.equal(await f.prepare(),false);await f.session.dispose();assert.equal(f.starts.length,0);assert.deepEqual(f.events,['removed-sync']);
});

test('metadata cannot overlap a purchase lane and a failed disconnect requests restart without undoing confirmed access',async t=>{
 const f=fixture(t);await f.prepare();await assert.rejects(createAppleStorePlanLookup({sdk:f.sdk})({products}),e=>e.code==='apple_plans_busy');
 f.sdk.endConnection=async()=>false;const buying=f.buy();await turn();f.update(receipt());assert.equal(await buying,true);await f.session.dispose();
 assert.equal(f.session.getSnapshot().phase,'completed');assert.equal(f.session.getSnapshot().restartRequired,true);
 await assert.rejects(createAppleStorePlanLookup({sdk:f.sdk})({products}),e=>e.code==='apple_plans_restart');
});

test('actual start fingerprint StoreKit callback JWS and server-verified reference cross both API handlers before exact finish',async t=>{
 const startBridge=fileURLToPath(new URL('./helpers/apple-purchase-start-bridge.py',import.meta.url));
 const confirmBridge=fileURLToPath(new URL('./helpers/apple-purchase-confirmation-bridge.py',import.meta.url));
 for(const environment of ['Sandbox','Production']){
  const child=spawn('python3',[confirmBridge,environment,'session'],{env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},stdio:['pipe','pipe','pipe']});
  child.stderr.resume();const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const timer=setTimeout(()=>child.kill('SIGKILL'),12000);t.after(()=>{clearTimeout(timer);if(child.exitCode===null)child.kill('SIGKILL');});
  assert.equal(JSON.parse((await lines.next()).value).ready,true);
  const client={auth:{getSession:async()=>({data:{session:{user:{id:userId},access_token:'fictional-user'}}})}};
  let startResponse,confirmationResponse;
  const f=fixture(t,{start:options=>startApplePurchase(client,userId,{...options,fetchImpl:async(url,request)=>{
   const parsed=new URL(url);startResponse=JSON.parse(execFileSync('python3',[startBridge],{encoding:'utf8',
    env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},input:JSON.stringify({path:parsed.pathname+parsed.search,
     method:request.method,authorization:request.headers.Authorization,body:request.body,environment})}));
   return Response.json(startResponse.payload,{status:startResponse.status});
  }}),confirm:options=>confirmApplePurchase(client,userId,{...options,fetchImpl:async(url,request)=>{
   const parsed=new URL(url);child.stdin.end(JSON.stringify({path:parsed.pathname+parsed.search,method:request.method,
    authorization:request.headers.Authorization,body:request.body})+'\n');
   confirmationResponse=JSON.parse((await lines.next()).value);
   assert.equal(JSON.parse(request.body).requestHash,startResponse.payload.requestHash);
   return Response.json(confirmationResponse.payload,{status:confirmationResponse.status});
  }})});
  f.sdk.requestPurchase=async request=>{
   f.events.push({purchase:request});child.stdin.write(JSON.stringify({stage:'receipt',context:startResponse.payload})+'\n');
   const seed=JSON.parse((await lines.next()).value);
   f.update(receipt({purchaseToken:seed.signedTransaction,id:seed.receiptTransactionId,transactionId:seed.receiptTransactionId,environmentIOS:environment}));
   return null;
  };
  assert.equal(await f.prepare(),true);assert.equal(await f.buy(),true);
  assert.equal(confirmationResponse.status,200);assert.equal(confirmationResponse.providerCalls,1);assert.ok(confirmationResponse.ocspCalls>=2);
  assert.equal(f.events.find(e=>e.finish).finish.purchase.transactionId,confirmationResponse.payload.receiptTransactionId);
  assert.equal(f.events.filter(e=>e.finish).length,1);assert.equal(f.events.filter(e=>e==='refresh').length,1);
  assert.notEqual(startResponse.payload.requestHash,'c'.repeat(64));assert.equal(f.session.getSnapshot().phase,'completed');
 }
});
