import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createApplePendingRecovery} from '../src/billing/apple-pending-recovery.mjs';
import {createAppleStorePlanLookup} from '../src/billing/apple-store-plans.mjs';
import {createAppleRecoveryCard} from '../src/billing/apple-recovery-card.mjs';
import {runApplePendingRecoveryAction} from '../src/billing/apple-pending-recovery-action.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const owner='11111111-1111-4111-8111-111111111111',token='22222222-2222-4222-8222-222222222222',intent='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444';
const original='20000000000000000',transaction='20000000000000001',signed='fictional.transaction.signature';
const products=['monthly','annual'].map(billing=>({plan:'agent',billing,productId:'hof.apple.'+billing}));
const capabilities={appleRecoveryAvailable:true,applePendingRecoveryVersion:1,applePendingRecoveryAvailable:true,appleQueueRecoveryAvailable:true,appleQueueContextVersion:2,appleQueueConfirmationVersion:1,decision:'has_access'};
const turn=()=>new Promise(done=>setImmediate(done));
const defer=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const context=(change={})=>{const now=Date.now();return {nativeApplePendingVersion:2,userId:owner,state:'owned',purchaseStarted:false,intentId:intent,requestHash:'a'.repeat(64),appAccountToken:token,environment:'Sandbox',productId:products[0].productId,billing:'monthly',createdAt:new Date(now-172800000).toISOString(),expiresAt:new Date(now-86400000).toISOString(),startedAt:new Date(now-172799000).toISOString(),originalTransactionId:original,products,...change};};
const row=(change={})=>({id:transaction,transactionId:transaction,productId:products[0].productId,store:'apple',storeId:'apple',purchaseState:'purchased',quantity:1,isAutoRenewing:true,transactionDate:Date.now()-200000000,appAccountToken:token,originalTransactionIdentifierIOS:original,environmentIOS:'Sandbox',appBundleIdIOS:'com.homeofferflow.agent',purchaseToken:signed,...change});
const proof=(change={})=>({nativeAppleQueueConfirmationVersion:1,intentId:intent,environment:'Sandbox',receiptTransactionId:transaction,state:'active',verifiedAt:new Date().toISOString(),finishAllowed:true,purchaseStarted:false,subscription:null,...change});
function fixture(t,changes={}){
 let current=true;const events=[],confirmations=[];const rows=[row()];
 const sdk={initConnection:async()=>{events.push('connect');return true;},endConnection:async()=>{events.push('end');return true;},
  getPendingTransactionsIOS:async()=>rows,finishTransaction:async request=>{events.push({finish:request});for(let i=rows.length-1;i>=0;i--)if(rows[i].transactionId===request.purchase.transactionId)rows.splice(i,1);},
  getTransactionJwsIOS:async sku=>{events.push({jws:sku});return signed;},requestPurchase:()=>assert.fail('No purchase'),clearTransactionIOS:()=>assert.fail('No queue clear')};
 const options={sdk,userId:owner,isCurrent:()=>current,contextVersion:2,loadContext:async()=>context(),confirm:async()=>assert.fail('Owned receipt cannot use first-purchase confirmation'),confirmQueue:async request=>{confirmations.push(request);events.push('confirm');return proof();},refresh:async()=>{events.push('refresh');},...changes};
 const model=createApplePendingRecovery(options);t.after(()=>model.dispose());return {model,sdk,events,rows,confirmations,options,setCurrent:value=>current=value};
}

test('owned receipt verifies then refreshes and finishes only that exact transaction without a new purchase',async t=>{
 const f=fixture(t);const a=f.model.recover(),b=f.model.recover();assert.equal(a,b);assert.equal(await a,true);await f.model.dispose();assert.equal(f.confirmations.length,1);
 assert.equal(f.events.indexOf('refresh')>f.events.indexOf('confirm'),true);assert.equal(f.events.filter(value=>value.finish).length,1);assert.equal(f.rows.length,0);
 const value=f.model.getSnapshot();assert.equal(value.queueReceiptVerified,true);assert.equal(value.currentState,'active');assert.equal(value.remainingReceipts,0);assert.equal(value.phase,'completed');assert.match(value.message,/Test receipt.*unchanged/);
 assert.doesNotMatch(JSON.stringify(value),/appAccountToken|originalTransaction|requestHash|receiptTransactionId|signature/);
});

test('multiple exact owned receipts make progress one explicit check at a time without auto retry',async t=>{
 const f=fixture(t,{confirmQueue:async request=>{f.confirmations.push(request);return proof({receiptTransactionId:f.rows[0].transactionId});}});
 f.rows.push(row({id:'20000000000000002',transactionId:'20000000000000002',transactionDate:Date.now()-1000}));
 assert.equal(await f.model.recover(),true);await f.model.dispose();assert.equal(f.confirmations.length,1);assert.equal(f.rows.length,1);assert.equal(f.model.getSnapshot().remainingReceipts,1);assert.equal(f.model.getSnapshot().canRecover,true);
 const next=createApplePendingRecovery({...f.options,confirmQueue:async request=>{f.confirmations.push(request);return proof({receiptTransactionId:f.rows[0].transactionId});}});t.after(()=>next.dispose());
 assert.equal(await next.recover(),true);await next.dispose();assert.equal(f.confirmations.length,2);assert.equal(f.rows.length,0);assert.equal(next.getSnapshot().remainingReceipts,0);
});

test('revoked, upgraded, expired or grace receipts require current server proof instead of local access inference',async t=>{
 for(const state of ['active','grace_period','expired','billing_retry','revoked','superseded']){
  const f=fixture(t,{confirmQueue:async()=>proof({state})});f.rows[0]=row({revocationDateIOS:Date.now()-1000,isUpgradedIOS:true,expirationDateIOS:Date.now()-1000});
  assert.equal(await f.model.recover(),true,state);assert.equal(f.model.getSnapshot().currentState,state);assert.equal(f.model.getSnapshot().queueReceiptVerified,true);
 }
});

test('registered original and account isolate foreign, missing and unrelated queue entries',async t=>{
 for(const change of [{appAccountToken:other},{originalTransactionIdentifierIOS:'99'},{originalTransactionIdentifierIOS:null},{productId:'other.product'},{environmentIOS:'Production'},{storeId:'play'}]){
  const f=fixture(t);f.rows[0]=row(change);assert.equal(await f.model.recover(),false);assert.equal(f.model.getSnapshot().phase,'queue_empty');assert.equal(f.confirmations.length,0);assert.equal(f.events.some(value=>value.finish),false);
 }
});

test('both configured products can belong to the original; SKU fallback uses the actual selected product',async t=>{
 const f=fixture(t);f.rows[0]=row({productId:products[1].productId,currentPlanId:products[1].productId,purchaseToken:null});assert.equal(await f.model.recover(),true);assert.deepEqual(f.events.find(value=>value.jws),{jws:products[1].productId});
});

test('identical duplicate events coalesce, but conflicting same-ID metadata leaves receipts untouched',async t=>{
 const f=fixture(t);f.rows.push({...f.rows[0]});assert.equal(await f.model.recover(),true);assert.equal(f.model.getSnapshot().remainingReceipts,0);assert.equal(f.confirmations.length,1);
 const g=fixture(t);g.rows.push(row({purchaseToken:'different.transaction.signature'}));assert.equal(await g.model.recover(),false);assert.equal(g.confirmations.length,0);assert.equal(g.events.some(value=>value.finish),false);
});

test('wrong, stale, unowned or malformed queue proof cannot refresh or finish',async t=>{
 for(const change of [{receiptTransactionId:'99'},{intentId:other},{environment:'Production'},{finishAllowed:false},{nativeAppleQueueConfirmationVersion:2},{state:'checking'},{verifiedAt:new Date(Date.now()-130000).toISOString()}]){
  const f=fixture(t,{confirmQueue:async()=>proof(change)});assert.equal(await f.model.recover(),false);assert.equal(f.events.includes('refresh'),false);assert.equal(f.events.some(value=>value.finish),false);assert.equal(f.model.getSnapshot().serverConfirmed,false);
 }
});

test('verified receipt with failed refresh or finalization is not described as failed payment',async t=>{
 const f=fixture(t,{refresh:async()=>{throw Error('PRIVATE');}});assert.equal(await f.model.recover(),false);assert.equal(f.model.getSnapshot().phase,'confirmed_unfinished');assert.match(f.model.getSnapshot().message,/Saved receipt verified/);assert.doesNotMatch(f.model.getSnapshot().message,/Purchase confirmed|PRIVATE/);assert.equal(f.events.some(value=>value.finish),false);
 const g=fixture(t);g.sdk.finishTransaction=async()=>{throw Error('PRIVATE');};assert.equal(await g.model.recover(),false);assert.equal(g.model.getSnapshot().queueReceiptVerified,true);
});

test('timeout of uncancellable finish retains lane and confirmed receipt state through settlement',async t=>{
 const waiting=defer(),f=fixture(t,{finishTimeoutMs:10});f.sdk.finishTransaction=()=>waiting.promise;assert.equal(await f.model.recover(),false);assert.equal(f.model.getSnapshot().phase,'confirmed_unfinished');assert.equal(f.model.getSnapshot().queueReceiptVerified,true);
 f.sdk.fetchProducts=async()=>[];const lookup=createAppleStorePlanLookup({sdk:f.sdk});await assert.rejects(lookup({products}),{code:'apple_plans_busy'});assert.equal(f.events.includes('end'),false);
 waiting.resolve();await f.model.dispose();assert.equal(f.events.includes('end'),true);assert.equal(f.model.getSnapshot().phase,'confirmed_unfinished');
});

test('account replacement, event mutation and late proof cannot retarget finishing',async t=>{
 const waiting=defer(),f=fixture(t,{confirmQueue:()=>waiting.promise});const work=f.model.recover();await turn();f.setCurrent(false);waiting.resolve(proof());assert.equal(await work,false);assert.equal(f.events.some(value=>value.finish),false);
 const g=fixture(t,{confirmQueue:async()=>{g.rows[0].transactionId='99';g.rows[0].id='99';g.rows[0].productId='changed.product';return proof();}});assert.equal(await g.model.recover(),true);assert.equal(g.events.find(value=>value.finish).finish.purchase.transactionId,transaction);
});

test('v2 first-attempt renewals select only one same-original receipt and preserve first-purchase confirmation',async t=>{
 const initial={...context(),state:'pending'};delete initial.originalTransactionId;delete initial.products;
 const f=fixture(t,{loadContext:async()=>initial,confirm:async()=>({intentId:intent,environment:'Sandbox',state:'active',confirmationState:'completed',verifiedAt:new Date().toISOString(),receiptTransactionId:transaction,purchaseStarted:false})});
 f.rows[0].transactionDate=Date.now()-10000;f.rows.push(row({id:'20000000000000002',transactionId:'20000000000000002',transactionDate:Date.now()}));
 assert.equal(await f.model.recover(),true);assert.equal(f.confirmations.length,0);assert.equal(f.model.getSnapshot().remainingReceipts,1);
});

test('account card exposes queue checks only after saved ownership verification and rechecks capability',async()=>{
 let calls=0,options=capabilities;const ui=listingInterviewHost({onLoadOptions:async()=>options,onRecover:async()=>({environment:'Production',state:'active',purchaseStarted:false,subscription:{status:'free_admin'}}),onRecoverPending:async({capabilities:checked})=>{assert.equal(checked,capabilities);calls++;return {phase:'completed',serverConfirmed:true,queueReceiptVerified:true,remainingReceipts:1};}},{factory:createAppleRecoveryCard});
 assert.equal(ui.button('Check unfinished Apple receipts'),undefined);await ui.button('Check saved Apple subscription').props.onPress();ui.render();assert.ok(ui.button('Check unfinished Apple receipts'));assert.equal(calls,0);
 await ui.button('Check unfinished Apple receipts').props.onPress();ui.render();assert.equal(calls,1);assert.match(ui.text,/Saved App Store receipt verified and finished.*More unfinished/);assert.doesNotMatch(ui.text,/Purchase confirmed/);
 options={...capabilities,appleQueueRecoveryAvailable:false};await ui.button('Check unfinished Apple receipts').props.onPress();ui.render();assert.equal(calls,1);assert.equal(ui.button('Check unfinished Apple receipts'),undefined);ui.unmount();
});

test('actual App callback passes verified capability and refreshes current account before queue finish',async t=>{
 const f=fixture(t);let refreshes=0;const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8'),start=app.indexOf('  const recoverMyApplePendingPurchase=useCallback'),end=app.indexOf('  const loadMyGoogleRecoveryOptions',start);
 const callback=vm.runInNewContext(app.slice(start,end)+'\nrecoverMyApplePendingPurchase;',{useCallback:fn=>fn,session:{user:{id:owner}},supabase:{},loadProfile:async()=>{refreshes++;},requestGateRef:{current:{captureAccount:()=>({owner}),isAccountCurrent:account=>account.owner===owner}},runApplePendingRecoveryAction,
  createNativeApplePendingRecovery:async options=>{assert.equal(options.capabilities,capabilities);return createApplePendingRecovery({...f.options,isCurrent:options.isCurrent,refresh:options.refresh});}});
 const result=await callback({isCurrent:()=>true,capabilities});assert.equal(result.phase,'completed');assert.equal(result.queueReceiptVerified,true);assert.equal(refreshes,1);assert.equal(f.events.filter(value=>value.finish).length,1);
});

test('verification limits remain visible without another attempt or private provider errors',async t=>{
 const f=fixture(t,{confirmQueue:async()=>{throw Object.assign(Error('PRIVATE'),{code:'apple_queue_limited'});}});assert.equal(await f.model.recover(),false);assert.equal(f.model.getSnapshot().verificationLimited,true);assert.equal(f.events.some(value=>value.finish),false);
 const ui=listingInterviewHost({onLoadOptions:async()=>capabilities,onRecover:async()=>({environment:'Production',state:'active',purchaseStarted:false,subscription:{status:'active'}}),onRecoverPending:async()=>f.model.getSnapshot()},{factory:createAppleRecoveryCard});
 await ui.button('Check saved Apple subscription').props.onPress();ui.render();await ui.button('Check unfinished Apple receipts').props.onPress();ui.render();assert.match(ui.text,/temporarily limited.*Wait before checking again/);assert.doesNotMatch(ui.text,/PRIVATE/);assert.ok(ui.button('Check unfinished Apple receipts'));ui.unmount();
});

test('actual completed context/Auth and current Apple proof drive SDK finalization in both environments',async t=>{
 const {spawn}=await import('node:child_process'),{createInterface}=await import('node:readline'),{fileURLToPath}=await import('node:url');
 const {loadApplePendingPurchase}=await import('../src/api/apple-pending-purchase.mjs');const {confirmAppleQueueReceipt}=await import('../src/api/apple-queue-confirmation.mjs');
 for(const environment of ['Sandbox','Production'])for(const state of ['active','expired','superseded']){
  const child=spawn('python3',[fileURLToPath(new URL('./helpers/apple-owned-queue-bridge.py',import.meta.url)),environment,state],{cwd:fileURLToPath(new URL('../../',import.meta.url)),env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},stdio:['pipe','pipe','pipe']});t.after(()=>child.kill());let errors='';child.stderr.on('data',chunk=>errors+=chunk);
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();const first=await lines.next();assert.equal(first.done,false,errors);const seed=JSON.parse(first.value);
  const client={auth:{getSession:async()=>({data:{session:{user:{id:seed.userId},access_token:'fictional-user'}}})}};let verified,refreshes=0,finishes=0;const methods=[];
  const fetchImpl=async(url,options)=>{methods.push(options.method);const parsed=new URL(url);child.stdin.write(JSON.stringify({path:parsed.pathname+parsed.search,method:options.method,authorization:options.headers.Authorization,body:options.body})+'\n');const line=await lines.next();assert.equal(line.done,false,errors);const value=JSON.parse(line.value);assert.equal(value.status,200,errors);if(options.method==='POST')verified=value;return Response.json(value.payload,{status:value.status});};
  const sdk={initConnection:async()=>true,endConnection:async()=>true,getPendingTransactionsIOS:async()=>[seed.receipt],finishTransaction:async request=>{assert.equal(refreshes,1);assert.equal(request.purchase.transactionId,verified.payload.receiptTransactionId);finishes++;},requestPurchase:()=>assert.fail('No purchase'),clearTransactionIOS:()=>assert.fail('No queue clearing')};
  const model=createApplePendingRecovery({sdk,userId:seed.userId,contextVersion:2,isCurrent:()=>true,loadContext:options=>loadApplePendingPurchase(client,seed.userId,{...options,version:2,fetchImpl}),confirm:()=>assert.fail('No initial purchase confirmation'),confirmQueue:options=>confirmAppleQueueReceipt(client,seed.userId,{...options,fetchImpl}),refresh:async()=>{refreshes++;}});t.after(()=>model.dispose());
  assert.equal(await model.recover(),true,errors);await model.dispose();assert.equal(finishes,1);assert.equal(refreshes,1);assert.equal(model.getSnapshot().currentState,state);assert.equal(model.getSnapshot().queueReceiptVerified,true);
  assert.equal(verified.providerCalls,1);assert.ok(verified.ocspCalls>=2);assert.deepEqual(methods,['GET','GET','POST']);assert.equal(verified.payload.subscription?.status??null,environment==='Production'&&state==='active'?'active':null);
 }
});
