import assert from 'node:assert/strict';
import test from 'node:test';
import {createApplePendingRecovery} from '../src/billing/apple-pending-recovery.mjs';
import {createAppleStorePlanLookup} from '../src/billing/apple-store-plans.mjs';
const userId='cccccccc-cccc-4ccc-8ccc-cccccccccccc',token='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',intent='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const transaction='20000000000000000',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd',signed='fictional.transaction.signature';
const turn=()=>new Promise(done=>setImmediate(done));
const defer=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const context=(change={})=>{const now=Date.now();return {nativeApplePendingVersion:1,userId,state:'pending',purchaseStarted:false,intentId:intent,
 requestHash:'c'.repeat(64),appAccountToken:token,environment:'Sandbox',productId:'fictional.agent.monthly',billing:'monthly',
 createdAt:new Date(now-172800000).toISOString(),expiresAt:new Date(now-86400000).toISOString(),
 startedAt:new Date(now-172799000).toISOString(),...change};};
const receipt=(change={})=>({id:transaction,transactionId:transaction,productId:'fictional.agent.monthly',store:'apple',storeId:'apple',
 purchaseState:'purchased',quantity:1,isAutoRenewing:true,transactionDate:Date.now(),purchaseToken:signed,
 appAccountToken:token,appBundleIdIOS:'com.homeofferflow.agent',environmentIOS:'Sandbox',...change});
const proof=(change={})=>({intentId:intent,environment:'Sandbox',state:'active',confirmationState:'completed',purchaseStarted:false,
 receiptTransactionId:transaction,verifiedAt:new Date().toISOString(),subscription:null,...change});
const products=['monthly','annual'].map(billing=>({plan:'agent',billing,productId:'fictional.agent.'+billing}));
function fixture(t,changes={}){
 const events=[],confirmations=[];let current=true;
 const sdk={initConnection:async()=>{events.push('connect');return true;},endConnection:async()=>{events.push('end');return true;},
  getPendingTransactionsIOS:async()=>{events.push('queue');return [receipt()];},
  finishTransaction:async request=>{events.push({finish:request});},getTransactionJwsIOS:async sku=>{events.push({jws:sku});return signed;},
  requestPurchase:()=>{throw Error('A recovery must never purchase.');},clearTransactionIOS:()=>{throw Error('A recovery must never clear the queue.');},
  restorePurchases:()=>{throw Error('No restore/sync action.');}};
 const adapters={sdk,userId,isCurrent:()=>current,loadContext:async()=>{events.push('lookup');return context();},
  confirm:async request=>{confirmations.push(request);events.push('confirm');return proof();},refresh:async()=>{events.push('refresh');},...changes};
 const model=createApplePendingRecovery(adapters);t.after(()=>model.dispose());
 return {model,sdk,events,confirmations,setCurrent:value=>current=value};
}

test('deliberate one-shot recovery confirms, refreshes then finishes exactly the existing transaction',async t=>{
 const f=fixture(t);assert.deepEqual(f.events,[]);const a=f.model.recover(),b=f.model.recover();assert.equal(a,b);assert.equal(await a,true);await f.model.dispose();
 assert.deepEqual(f.events.filter(x=>typeof x==='string'),['lookup','connect','queue','confirm','refresh','end']);
 assert.equal(f.confirmations.length,1);assert.equal(f.confirmations[0].intentId,intent);assert.equal(f.confirmations[0].requestHash,'c'.repeat(64));assert.equal(f.confirmations[0].signedTransaction,signed);
 const finishes=f.events.filter(x=>x.finish);assert.equal(finishes.length,1);assert.equal(finishes[0].finish.purchase.transactionId,transaction);assert.equal(finishes[0].finish.isConsumable,false);
 assert.equal(f.model.getSnapshot().phase,'completed');assert.equal(f.model.getSnapshot().serverConfirmed,true);
 assert.doesNotMatch(JSON.stringify(f.model.getSnapshot()),/signature|receiptTransactionId|appAccountToken|intentId|requestHash/);
 assert.equal(await f.model.recover(),true);
});

test('none, unsupported or invalid owned contexts never connect to StoreKit',async t=>{
 for(const state of ['none','unavailable','foreign']){
  const f=fixture(t,{loadContext:async()=>state==='foreign'?context({userId:other}):{nativeApplePendingVersion:1,userId,state,purchaseStarted:false}});
  assert.equal(await f.model.recover(),false);assert.deepEqual(f.events,[]);assert.equal(f.confirmations.length,0);
  assert.equal(f.model.getSnapshot().phase,state==='none'?'no_attempt':'recovery_required');
 }
});

test('other accounts/products/store/environment/bundles/old or future transactions stay untouched',async t=>{
 const variants=[{appAccountToken:other},{appAccountToken:null},{productId:'other.product'},{store:'google'},{storeId:'play'},
  {environmentIOS:'Production'},{appBundleIdIOS:'other.bundle'},{currentPlanId:'other.plan'},
  {transactionDate:Date.now()-200000000},{transactionDate:Date.now()+100000},{transactionDate:NaN}];
 for(const change of variants){const f=fixture(t);f.sdk.getPendingTransactionsIOS=async()=>[receipt(change)];
  assert.equal(await f.model.recover(),false);assert.equal(f.confirmations.length,0);assert.equal(f.events.some(x=>x.finish),false);
 }
});

test('a matching receipt can coexist with unrelated queue entries but ambiguity is not guessed',async t=>{
 const f=fixture(t);f.sdk.getPendingTransactionsIOS=async()=>[receipt({appAccountToken:other}),receipt(),receipt({productId:'other.product'})];assert.equal(await f.model.recover(),true);
 for(const rows of [[],[receipt(),receipt()],[receipt(),receipt({transactionId:'3',id:'3'})],Array(101).fill(receipt()),null]){
  const g=fixture(t);g.sdk.getPendingTransactionsIOS=async()=>rows;assert.equal(await g.model.recover(),false);assert.equal(g.confirmations.length,0);assert.equal(g.events.some(x=>x.finish),false);
 }
});

test('pending, revoked, upgraded, unsupported or malformed receipts are never finished',async t=>{
 for(const change of [{purchaseState:'pending'},{purchaseState:'unknown'},{revocationDateIOS:Date.now()},{isUpgradedIOS:true},
  {advancedCommerceInfoIOS:{}},{bundleProductIdIOS:'bundle'},{bundleOriginalTransactionIdIOS:'2'},
  {quantity:2},{quantityIOS:2},{transactionId:'bad'},{id:'different'}, {purchaseToken:''},{purchaseToken:'invalid'},{purchaseToken:123}]){
  const f=fixture(t);f.sdk.getPendingTransactionsIOS=async()=>[receipt(change)];assert.equal(await f.model.recover(),false);assert.equal(f.confirmations.length,0);assert.equal(f.events.some(x=>x.finish),false);
  assert.equal(f.model.getSnapshot().phase,change.purchaseState==='pending'?'pending':'recovery_required');
 }
});

test('fallback JWS uses the SKU and the server must verify the exact queued transaction',async t=>{
 const f=fixture(t);f.sdk.getPendingTransactionsIOS=async()=>[receipt({purchaseToken:null,expirationDateIOS:Date.now()-100000})];assert.equal(await f.model.recover(),true);
 assert.deepEqual(f.events.find(x=>x.jws),{jws:'fictional.agent.monthly'});
 const g=fixture(t,{confirm:async()=>proof({receiptTransactionId:'3'})});g.sdk.getPendingTransactionsIOS=async()=>[receipt({purchaseToken:undefined})];
 assert.equal(await g.model.recover(),false);assert.equal(g.events.some(x=>x.finish),false);assert.equal(g.events.includes('refresh'),true);assert.equal(g.model.getSnapshot().phase,'confirmed_unfinished');
});

test('server rejects, wrong proof and expired proof do not refresh or finish',async t=>{
 for(const change of [{intentId:other},{environment:'Production'},{state:'expired'},{confirmationState:'pending'},{purchaseStarted:true},{verifiedAt:new Date(Date.now()-300000).toISOString()}]){
  const f=fixture(t,{confirm:async()=>proof(change)});assert.equal(await f.model.recover(),false);assert.equal(f.events.includes('refresh'),false);assert.equal(f.events.some(x=>x.finish),false);
 }
 const f=fixture(t,{confirm:async()=>{throw Error('PRIVATE_SERVER_DETAIL');}});assert.equal(await f.model.recover(),false);assert.doesNotMatch(f.model.getSnapshot().message,/PRIVATE/);
});

test('post-confirmation refresh or finish errors preserve confirmed status and never retry',async t=>{
 const f=fixture(t,{refresh:async()=>{throw Error('PRIVATE');}});assert.equal(await f.model.recover(),false);assert.equal(f.events.some(x=>x.finish),false);assert.equal(f.model.getSnapshot().phase,'confirmed_unfinished');assert.equal(f.model.getSnapshot().serverConfirmed,true);
 const g=fixture(t);g.sdk.finishTransaction=async request=>{g.events.push({finish:request});throw Error('PRIVATE');};assert.equal(await g.model.recover(),false);assert.equal(await g.model.recover(),false);assert.equal(g.events.filter(x=>x.finish).length,1);assert.match(g.model.getSnapshot().message,/Purchase confirmed/);
});

test('receipt mutation during confirmation cannot retarget the exact finish',async t=>{
 const saved=receipt();const f=fixture(t,{confirm:async()=>{saved.id='3';saved.transactionId='3';saved.productId='other.product';saved.appAccountToken=other;return proof();}});
 f.sdk.getPendingTransactionsIOS=async()=>[saved];assert.equal(await f.model.recover(),true);assert.equal(f.events.find(x=>x.finish).finish.purchase.transactionId,transaction);assert.equal(f.events.find(x=>x.finish).finish.purchase.productId,'fictional.agent.monthly');
});

test('account replacement or disposal after lookup, queue, confirmation or finalizing suppresses later work',async t=>{
 for(const stage of ['lookup','queue','confirm']){
  const pending=defer();const g=fixture(t,stage==='lookup'?{loadContext:()=>pending.promise}:stage==='confirm'?{confirm:()=>pending.promise}:{});
  if(stage==='queue')g.sdk.getPendingTransactionsIOS=()=>pending.promise;
  const work=g.model.recover();await turn();g.setCurrent(false);pending.resolve(stage==='lookup'?context():stage==='queue'?[receipt()]:proof());assert.equal(await work,false);assert.equal(g.events.some(x=>x.finish),false);
 }
 const f=fixture(t);f.model.subscribe(value=>{if(value.phase==='finalizing')f.setCurrent(false);});assert.equal(await f.model.recover(),false);assert.equal(f.events.includes('refresh'),false);
 const pending=defer(),g=fixture(t,{loadContext:()=>pending.promise});const work=g.model.recover();await g.model.dispose();assert.equal(await work,false);pending.resolve(context());await turn();assert.deepEqual(g.events,[]);
});

test('lookup and confirmation deadlines return promptly and suppress late work',async t=>{
 for(const stage of ['lookup','confirm']){
  const pending=defer(),f=fixture(t,{...(stage==='lookup'?{lookupTimeoutMs:10,loadContext:()=>pending.promise}:{confirmationTimeoutMs:10,confirm:()=>pending.promise})});
  assert.equal(await f.model.recover(),false);pending.resolve(stage==='lookup'?context():proof());await turn();assert.equal(f.events.includes('refresh'),false);assert.equal(f.events.some(x=>x.finish),false);
 }
});

test('noncancellable queue and finish keep the SDK lane through timeout and settlement',async t=>{
 for(const stage of ['queue','finish']){
  const pending=defer(),f=fixture(t,stage==='queue'?{queueTimeoutMs:10}:{finishTimeoutMs:10});
  if(stage==='queue')f.sdk.getPendingTransactionsIOS=()=>pending.promise;else f.sdk.finishTransaction=()=>pending.promise;
  assert.equal(await f.model.recover(),false);assert.equal(f.events.includes('end'),false);
  // Constructor validates metadata methods, but the busy lane must prevent all I/O.
  f.sdk.fetchProducts=()=>{throw Error('must stay disconnected');};const lookup=createAppleStorePlanLookup({sdk:f.sdk});await assert.rejects(lookup({products}),{code:'apple_plans_busy'});
  pending.resolve(stage==='queue'?[receipt()]:undefined);await f.model.dispose();assert.equal(f.events.filter(x=>x==='end').length,1);assert.equal(f.events.some(x=>x.finish),false);
 }
});

test('uncertain disconnect poisons the shared lane until app restart',async t=>{
 const f=fixture(t);f.sdk.endConnection=async()=>false;assert.equal(await f.model.recover(),true);await f.model.dispose();assert.equal(f.model.getSnapshot().restartRequired,true);assert.equal(f.model.getSnapshot().phase,'completed');
 f.sdk.fetchProducts=()=>{throw Error('must not connect');};const lookup=createAppleStorePlanLookup({sdk:f.sdk});await assert.rejects(lookup({products}),{code:'apple_plans_restart'});
});

test('another store operation refuses recovery without disconnecting its lane',async t=>{
 const pending=defer(),f=fixture(t);f.sdk.getPendingTransactionsIOS=()=>pending.promise;const first=f.model.recover();await turn();
 const g=createApplePendingRecovery({sdk:f.sdk,userId,loadContext:async()=>context(),confirm:async()=>proof(),refresh:async()=>{}});assert.equal(await g.recover(),false);assert.match(g.getSnapshot().message,/Another store check/);await g.dispose();assert.equal(f.events.includes('end'),false);
 pending.resolve([receipt()]);assert.equal(await first,true);
});

test('actual owned lookup and initial JWS verification recover one unfinished receipt in both environments',async t=>{
 const {spawn}=await import('node:child_process'),{createInterface}=await import('node:readline'),{fileURLToPath}=await import('node:url');
 const {loadApplePendingPurchase}=await import('../src/api/apple-pending-purchase.mjs');
 const {confirmApplePurchase}=await import('../src/api/apple-purchase-confirmation.mjs');
 for(const environment of ['Sandbox','Production']){
  const child=spawn('python3',[fileURLToPath(new URL('./helpers/apple-pending-recovery-bridge.py',import.meta.url)),environment],{
   cwd:fileURLToPath(new URL('../../',import.meta.url)),env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},stdio:['pipe','pipe','pipe']});
  let errors='';child.stderr.on('data',value=>errors+=value);t.after(()=>child.kill());
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();const ready=JSON.parse((await lines.next()).value);assert.equal(ready.userId,userId);
  const client={auth:{getSession:async()=>({data:{session:{user:{id:userId},access_token:'fictional-user'}}})}};
  let lookup,verified,refreshes=0;const finishes=[];
  const exchange=async(url,options)=>{
   const parsed=new URL(url);child.stdin.write(JSON.stringify({path:parsed.pathname+parsed.search,method:options.method,authorization:options.headers.Authorization,body:options.body})+'\n');
   const message=await lines.next();assert.equal(message.done,false,errors);return JSON.parse(message.value);
  };
  const sdk={initConnection:async()=>true,endConnection:async()=>true,getPendingTransactionsIOS:async()=>[lookup.receipt],
   finishTransaction:async request=>{assert.equal(refreshes,1);assert.equal(verified.status,200);assert.equal(request.purchase.transactionId,verified.payload.receiptTransactionId);finishes.push(request);},
   requestPurchase:()=>assert.fail('A recovery must not purchase.'),clearTransactionIOS:()=>assert.fail('A recovery must not clear receipts.')};
  const model=createApplePendingRecovery({sdk,userId,isCurrent:()=>true,refresh:async()=>{refreshes++;},
   loadContext:options=>loadApplePendingPurchase(client,userId,{...options,fetchImpl:async(url,request)=>{
    lookup=await exchange(url,request);return Response.json(lookup.payload,{status:lookup.status});}}),
   confirm:options=>confirmApplePurchase(client,userId,{...options,fetchImpl:async(url,request)=>{
    verified=await exchange(url,request);return Response.json(verified.payload,{status:verified.status});}})});
  t.after(()=>model.dispose());assert.equal(await model.recover(),true,errors);await model.dispose();
  assert.equal(finishes.length,1);assert.equal(refreshes,1);assert.equal(verified.providerCalls,1);assert.ok(verified.ocspCalls>=2);
  assert.equal(lookup.reads.length,4);assert.ok(Date.parse(lookup.payload.expiresAt)<Date.now());
  assert.equal(model.getSnapshot().phase,'completed');assert.equal(model.getSnapshot().serverConfirmed,true);
  assert.equal(verified.payload.subscription===null,environment==='Sandbox');
  assert.deepEqual(verified.rpcCalls,['hof_claim_apple_initial_verification','hof_bind_apple_subscription_owner','hof_prepare_apple_entitlement_check','hof_apply_apple_initial_entitlement','hof_effective_agent_subscription','hof_finish_store_verification']);
 }
});
