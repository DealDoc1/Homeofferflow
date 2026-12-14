import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {confirmGooglePurchase,projectGooglePurchaseConfirmation} from '../src/api/google-purchase-confirmation.mjs';
import {recoverGooglePurchase} from '../src/api/google-purchase-recovery.mjs';
import {createGoogleReceiptConfirmation} from '../src/billing/google-receipt-confirmation.mjs';

const owner='cccccccc-cccc-4ccc-8ccc-cccccccccccc',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const intent='ffffffff-ffff-4fff-8fff-ffffffffffff',purchaseToken='fictional.private/token+only_123456789';
const requestHash='a'.repeat(64);
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const payload=(changes={})=>({nativeGoogleConfirmationVersion:1,userId:owner,intentId:intent,
 environment:'Production',state:'active',confirmationState:'completed',verifiedAt:new Date().toISOString(),
 subscription:null,purchaseStarted:false,...changes});
function fixture(){
 let session={user:{id:owner},access_token:'fictional-user'};
 const calls=[],client={auth:{getSession:async()=>({data:{session}}),refreshSession:async()=>{throw Error('No automatic replay');}}};
 const options={intentId:intent,requestHash,purchaseToken,
  fetchImpl:async(url,request)=>{calls.push({url,request});return Response.json(payload());}};
 return {client,options,calls,setSession:value=>session=value,run:()=>confirmGooglePurchase(client,owner,options)};
}

test('the native receipt traverses actual Auth, ownership, Google verification and entitlement completion fixtures',async()=>{
 const bridge=fileURLToPath(new URL('./helpers/google-purchase-confirmation-bridge.py',import.meta.url));
 for(const scenario of [{environment:'Production'},{environment:'Sandbox'},{state:'pending'},{lostAck:true}]){
  const f=fixture();let receipt;
  f.options.fetchImpl=async(url,request)=>{
   f.calls.push({url,request});const parsed=new URL(url);
   receipt=JSON.parse(execFileSync('python3',[bridge],{encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},
    input:JSON.stringify({path:parsed.pathname+parsed.search,method:request.method,body:request.body,
     authorization:request.headers.Authorization,...scenario})}));
   return Response.json(receipt.payload,{status:receipt.status});
  };
  const result=await f.run();
  assert.equal(result.intentId,intent);assert.equal(result.purchaseStarted,false);assert.equal(f.calls.length,1);
  assert.equal(result.confirmationState,scenario.state==='pending'?'pending':'completed');
  assert.equal(result.environment,scenario.environment==='Sandbox'?'Sandbox':'Production');
  assert.equal(result.subscription?.status??null,scenario.environment==='Sandbox'||scenario.state==='pending'?null:'active');
  assert.equal(receipt.rpcCalls.filter(name=>name==='hof_claim_google_initial_verification').length,1);
  assert.equal(receipt.rpcCalls.includes('hof_apply_google_entitlement'),scenario.state!=='pending');
  assert.doesNotMatch(JSON.stringify(result),/purchaseToken|tokenCiphertext|leaseToken|checkNonce|fictional\.private/);
 }
});

test('confirmation sends only the exact existing intent receipt envelope to the canonical server once',async()=>{
 const f=fixture();await f.run();const {url,request}=f.calls[0];
 assert.equal(url,'https://www.homeofferflow.com/api/create-billing-portal?scope=native_google_confirmation');
 assert.deepEqual(JSON.parse(request.body),{nativeGoogleConfirmationVersion:1,intentId:intent,requestHash,purchaseToken});
 assert.equal(request.method,'POST');assert.equal(request.credentials,'omit');assert.equal(request.redirect,'error');
 assert.equal(request.cache,'no-store');assert.equal(request.headers.Authorization,'Bearer fictional-user');
 assert.equal(f.calls.length,1);
});

test('confirmation requires matching owner, intent, version, current proof and consistent server state',()=>{
 for(const changes of [{nativeGoogleConfirmationVersion:true},{nativeGoogleConfirmationVersion:2},{userId:other},
  {intentId:other},{purchaseStarted:true},{confirmationState:'paid'},{state:'pending'},
  {confirmationState:'pending',state:'expired'},{confirmationState:'recovery_required',state:'active'},
  {verifiedAt:new Date(Date.now()-241000).toISOString()},{verifiedAt:new Date(Date.now()+6000).toISOString()},
  {subscription:{}},{environment:'Other'}])assert.throws(()=>projectGooglePurchaseConfirmation(payload(changes),owner,intent));
 for(const state of ['active','pending'])assert.equal(projectGooglePurchaseConfirmation(payload({confirmationState:'pending',state}),owner,intent).confirmationState,'pending');
 for(const state of ['expired','canceled','grace_period','on_hold','paused','pending_canceled'])
  assert.equal(projectGooglePurchaseConfirmation(payload({confirmationState:'recovery_required',state}),owner,intent).confirmationState,'recovery_required');
 assert.equal(projectGooglePurchaseConfirmation(payload({environment:'Sandbox',subscription:null}),owner,intent).subscription,null);
 const result=projectGooglePurchaseConfirmation(payload({purchaseToken:'PRIVATE',leaseToken:'PRIVATE'}),owner,intent);
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
});

test('malformed receipt, request identity or timeout is refused before transport',async()=>{
 for(const change of [{intentId:null},{intentId:'bad'},{requestHash:'A'.repeat(64)},{requestHash:'bad'},
  {purchaseToken:'short'},{purchaseToken:'x'.repeat(4097)},{purchaseToken:'private token with spaces'},
  {timeoutMs:0},{timeoutMs:190001},{timeoutMs:NaN}]){
  const f=fixture();Object.assign(f.options,change);await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
});

test('missing, foreign or stale sessions cannot submit a receipt',async()=>{
 for(const mode of ['missing','foreign','stale']){
  const f=fixture();if(mode==='missing')f.setSession(null);if(mode==='foreign')f.setSession({user:{id:other},access_token:'foreign'});
  if(mode==='stale')f.options.isCurrent=()=>false;
  await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
});

test('failure replies and lost responses stay sanitized and are never automatically retried',async()=>{
 for(const status of [401,409,429,503,'network']){
  const f=fixture();let count=0;f.options.fetchImpl=async()=>{count++;if(status==='network')throw Error(purchaseToken);return new Response(purchaseToken,{status});};
  await assert.rejects(f.run(),error=>{
   assert.ok(!error.message.includes(purchaseToken));
   assert.equal(error.code,status===401?'session_expired':status===409?'google_confirmation_unmatched':status===429?'google_confirmation_limited':'google_confirmation_unconfirmed');
   return true;
  });assert.equal(count,1);
 }
});

test('confirmation and recovery share one owner gate in either direction and release after completion',async()=>{
 for(const firstKind of ['confirmation','recovery']){
  const f=fixture(),entered=deferred(),reply=deferred();
  const options={intentId:intent,fetchImpl:async()=>{entered.resolve();return reply.promise;}};
  f.options.fetchImpl=options.fetchImpl;
  const first=firstKind==='confirmation'?f.run():recoverGooglePurchase(f.client,owner,options);
  await entered.promise;
  if(firstKind==='confirmation')await assert.rejects(recoverGooglePurchase(f.client,owner,options),error=>error.code==='google_recovery_limited');
  else await assert.rejects(f.run(),error=>error.code==='google_confirmation_limited');
  reply.resolve(Response.json(firstKind==='confirmation'?payload():{...payload(),nativeGoogleRecoveryVersion:1}));
  await first;
  f.options.fetchImpl=async()=>Response.json(payload());await f.run();
 }
});

test('account changes during transport or response parsing suppress the confirmation',async()=>{
 for(const stage of ['transport','body']){
  const f=fixture();f.options.fetchImpl=async()=>{
   if(stage==='transport')f.setSession({user:{id:other},access_token:'foreign'});
   return {status:200,ok:true,headers:new Headers(),text:async()=>{
    if(stage==='body')f.setSession({user:{id:other},access_token:'foreign'});return JSON.stringify(payload());}};
  };
  await assert.rejects(f.run(),error=>error.code==='account_changed');
 }
});

test('oversized, malformed, old-server and late responses cannot become confirmation',async()=>{
 for(const mode of ['length','body','json','health','late','hung-auth']){
  const f=fixture();if(['late','hung-auth'].includes(mode))f.options.timeoutMs=5;
  if(mode==='hung-auth')f.client.auth.getSession=()=>new Promise(()=>{});
  f.options.fetchImpl=async()=>{
   if(mode==='late')await new Promise(resolve=>setTimeout(resolve,20));
   return {status:200,ok:true,headers:new Headers(mode==='length'?{'content-length':'4097'}:{}),
    text:async()=>mode==='body'?'x'.repeat(4097):mode==='json'?'PRIVATE':JSON.stringify(mode==='health'?{ok:true}:payload())};
  };
  await assert.rejects(f.run(),error=>!error.message.includes('PRIVATE'));
 }
});

test('duplicate store callbacks share one confirmation and refresh; different receipts do not start another attempt',async()=>{
 const reply=deferred(),events=[];let confirmations=0,refreshes=0;
 const model=createGoogleReceiptConfirmation({confirm:async token=>{assert.equal(token,purchaseToken);confirmations++;return reply.promise;},refresh:async()=>{refreshes++;}});
 model.subscribe(value=>events.push(value));const first=model.accept(purchaseToken);
 assert.equal(model.accept(purchaseToken),first);assert.equal(await model.accept('another-fictional-token'),false);
 await Promise.resolve();assert.equal(model.getSnapshot().busy,true);reply.resolve(payload());assert.equal(await first,true);
 assert.equal(confirmations,1);assert.equal(refreshes,1);assert.equal(model.getSnapshot().phase,'completed');
 assert.equal(model.getSnapshot().busy,false);assert.equal(model.getSnapshot().canRecover,false);
 assert.ok(events.some(value=>value.busy));assert.ok(!JSON.stringify(model.getSnapshot()).includes(purchaseToken));
 assert.equal(await model.accept(purchaseToken),true);assert.equal(confirmations,1);model.dispose();
});

test('pending and Sandbox confirmations refresh authoritative access without claiming a production purchase',async()=>{
 for(const changes of [{confirmationState:'pending',state:'pending'},{environment:'Sandbox'}]){
  let refreshed=0;const model=createGoogleReceiptConfirmation({confirm:async()=>payload(changes),refresh:async()=>{refreshed++;}});
  assert.equal(await model.accept(purchaseToken),true);assert.equal(refreshed,1);
  assert.match(model.getSnapshot().message,changes.environment==='Sandbox'?/access is unchanged/:/still pending/);
  model.dispose();
 }
});

test('unconfirmed receipt or failed access refresh requires recovery without another receipt attempt',async()=>{
 for(const stage of ['confirmation','refresh']){
  let confirmations=0;const model=createGoogleReceiptConfirmation({confirm:async()=>{confirmations++;if(stage==='confirmation')throw Error('PRIVATE');return payload();},
   refresh:async()=>{if(stage==='refresh')throw Error('PRIVATE');}});
  assert.equal(await model.accept(purchaseToken),false);assert.equal(model.getSnapshot().phase,'recovery_required');
  assert.equal(model.getSnapshot().canRecover,true);assert.doesNotMatch(model.getSnapshot().message,/PRIVATE/);
  assert.equal(await model.accept(purchaseToken),false);assert.equal(confirmations,1);model.dispose();
 }
});

test('changed account or disposed model suppresses late receipt and access-refresh results',async()=>{
 for(const stage of ['confirmation','refresh'])for(const leave of ['account','dispose']){
  const wait=deferred();let current=true,refreshes=0,updates=0;
  const model=createGoogleReceiptConfirmation({isCurrent:()=>current,
   confirm:async()=>stage==='confirmation'?wait.promise:payload(),refresh:async()=>{refreshes++;if(stage==='refresh')await wait.promise;}});
  model.subscribe(()=>updates++);const first=model.accept(purchaseToken);
  while(stage==='refresh'&&refreshes===0)await Promise.resolve();
  if(stage==='confirmation')await Promise.resolve();
  const prior=updates;if(leave==='account')current=false;else model.dispose();
  wait.resolve(payload());assert.equal(await first,false);assert.equal(updates,prior);
  if(stage==='confirmation')assert.equal(refreshes,0);model.dispose();
 }
});
