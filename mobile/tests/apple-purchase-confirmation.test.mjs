import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {confirmApplePurchase,projectApplePurchaseConfirmation} from '../src/api/apple-purchase-confirmation.mjs';
import {recoverApplePurchase} from '../src/api/apple-purchase-recovery.mjs';
import {startApplePurchase} from '../src/api/apple-purchase-start.mjs';
const owner='cccccccc-cccc-4ccc-8ccc-cccccccccccc',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const intent='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',signedTransaction='fictional.transaction.signature';
const payload=(change={})=>({nativeAppleConfirmationVersion:1,userId:owner,intentId:intent,environment:'Sandbox',
 confirmationState:'completed',state:'active',verifiedAt:new Date().toISOString(),subscription:null,purchaseStarted:false,...change});
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const turn=()=>new Promise(done=>setImmediate(done));
function fixture(){
 let session={user:{id:owner},access_token:'fictional-user'};
 const calls=[],client={auth:{getSession:async()=>({data:{session}}),refreshSession:async()=>{throw Error('No replay');}}};
 const options={intentId:intent,requestHash:'c'.repeat(64),signedTransaction,
  fetchImpl:async(url,request)=>{calls.push({url,request});return Response.json(payload());}};
 return {client,options,calls,setSession:value=>session=value,run:()=>confirmApplePurchase(client,owner,options)};
}

test('actual native signed receipt crosses HTTP Auth real Apple certificates OCSP status and fenced RPC fixtures',async t=>{
 const bridge=fileURLToPath(new URL('./helpers/apple-purchase-confirmation-bridge.py',import.meta.url));
 for(const environment of ['Sandbox','Production']){
  const child=spawn('python3',[bridge,environment],{env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},stdio:['pipe','pipe','pipe']});
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();child.stderr.resume();
  const timer=setTimeout(()=>child.kill('SIGKILL'),12000);t.after(()=>{clearTimeout(timer);if(child.exitCode===null)child.kill('SIGKILL');});
  const seed=JSON.parse((await lines.next()).value),f=fixture();f.options.signedTransaction=seed.signedTransaction;
  f.options.fetchImpl=async(url,request)=>{
   f.calls.push({url,request});const parsed=new URL(url);
   child.stdin.end(JSON.stringify({path:parsed.pathname+parsed.search,method:request.method,body:request.body,authorization:request.headers.Authorization})+'\n');
   const response=JSON.parse((await lines.next()).value);
   assert.equal(response.providerCalls,1);assert.ok(response.ocspCalls>=2);
   assert.deepEqual(response.rpcCalls,['hof_claim_apple_initial_verification','hof_bind_apple_subscription_owner',
    'hof_prepare_apple_entitlement_check','hof_apply_apple_initial_entitlement','hof_effective_agent_subscription','hof_finish_store_verification']);
   return Response.json(response.payload,{status:response.status});
  };
  const result=await f.run();assert.equal(result.environment,environment);assert.equal(result.confirmationState,'completed');
  assert.equal(result.subscription?.status??null,environment==='Production'?'active':null);assert.equal(f.calls.length,1);
  assert.doesNotMatch(JSON.stringify(result),/signedTransaction|leaseToken|originalTransactionId|checkNonce/);
 }
});

test('one exact owned receipt is sent without SDK browser cookies retries or client entitlement authority',async()=>{
 const f=fixture();await f.run();const {url,request}=f.calls[0];
 assert.equal(url,'https://www.homeofferflow.com/api/create-billing-portal?scope=native_apple_confirmation');
 assert.deepEqual(JSON.parse(request.body),{nativeAppleConfirmationVersion:1,intentId:intent,requestHash:'c'.repeat(64),signedTransaction});
 assert.equal(request.credentials,'omit');assert.equal(request.redirect,'error');assert.equal(request.cache,'no-store');assert.equal(request.method,'POST');
});

test('confirmation projection requires current owned completed proof and never infers paid Sandbox access',()=>{
 for(const change of [{nativeAppleConfirmationVersion:true},{userId:other},{intentId:other},{state:'expired'},
  {confirmationState:'pending'},{purchaseStarted:true},{environment:'Live'},{subscription:{}},
  {verifiedAt:new Date(Date.now()-241000).toISOString()},{verifiedAt:new Date(Date.now()+6000).toISOString()}])
  assert.throws(()=>projectApplePurchaseConfirmation(payload(change),owner,intent));
 const value=projectApplePurchaseConfirmation(payload({signedTransaction:'PRIVATE',leaseToken:'PRIVATE'}),owner,intent);
 assert.equal(value.subscription,null);assert.doesNotMatch(JSON.stringify(value),/PRIVATE/);
 assert.equal(projectApplePurchaseConfirmation(payload({state:'grace_period'}),owner,intent).state,'grace_period');
 assert.equal(projectApplePurchaseConfirmation(payload({receiptTransactionId:'20000000000000000'}),owner,intent).receiptTransactionId,'20000000000000000');
 for(const receiptTransactionId of [0,true,'bad','0'])assert.throws(()=>projectApplePurchaseConfirmation(payload({receiptTransactionId}),owner,intent));
});

test('malformed oversized or foreign receipt identity is refused before transport',async()=>{
 for(const change of [{signedTransaction:'bad'},{signedTransaction:'a'.repeat(32768)+'.b.c'},{requestHash:'bad'},
  {requestHash:'A'.repeat(64)},{intentId:'bad'},{timeoutMs:0}]){
  const f=fixture();Object.assign(f.options,change);await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
});

test('Apple receipt confirmation shares the owner gate with start and saved recovery',async()=>{
 const f=fixture(),pending=deferred();f.options.fetchImpl=()=>pending.promise;const first=f.run();await turn();
 await assert.rejects(f.run(),e=>e.code==='apple_confirmation_limited');
 await assert.rejects(recoverApplePurchase(f.client,owner),e=>e.code==='apple_recovery_limited');
 await assert.rejects(startApplePurchase(f.client,owner,{plan:{billing:'monthly',productId:'fixture.monthly'},confirmed:true}),e=>e.code==='apple_start_busy');
 pending.resolve(Response.json(payload()));await first;
});

test('missing foreign and late account replacement suppress receipt submission or returned proof',async()=>{
 for(const session of [null,{user:{id:other},access_token:'other'}]){
  const f=fixture();f.setSession(session);await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
 const f=fixture();f.options.fetchImpl=async()=>{f.setSession({user:{id:other},access_token:'other'});return Response.json(payload());};
 await assert.rejects(f.run(),e=>e.code==='account_changed');
});

test('bounded failures never retry or show private provider errors',async()=>{
 for(const status of [401,409,429,500,503]){
  const f=fixture();let calls=0;f.options.fetchImpl=async()=>{calls++;return Response.json({error:'PRIVATE'},{status});};
  await assert.rejects(f.run(),e=>!e.message.includes('PRIVATE'));assert.equal(calls,1);
 }
});

test('malformed and oversized responses cannot report completed access',async()=>{
 for(const response of [new Response('not-json'),new Response(' '.repeat(4097)),new Response('{}',{headers:{'content-length':'4097'}})]){
  const f=fixture();f.options.fetchImpl=async()=>response;await assert.rejects(f.run());
 }
});

test('timeout and view disposal suppress late completion without automatic replay',async()=>{
 const f=fixture(),pending=deferred();f.options.timeoutMs=10;f.options.fetchImpl=()=>pending.promise;
 await assert.rejects(f.run());pending.resolve(Response.json(payload()));await turn();
 const g=fixture(),late=deferred();let current=true;g.options.isCurrent=()=>current;g.options.fetchImpl=()=>late.promise;
 const request=g.run();await turn();current=false;late.resolve(Response.json(payload()));await assert.rejects(request,e=>e.code==='account_changed');
});
