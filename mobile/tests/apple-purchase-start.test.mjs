import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {startApplePurchase,projectApplePurchaseStart} from '../src/api/apple-purchase-start.mjs';
import {recoverApplePurchase} from '../src/api/apple-purchase-recovery.mjs';

const owner='cccccccc-cccc-4ccc-8ccc-cccccccccccc',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const intent='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',account='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const plan={billing:'monthly',productId:'fictional.agent.monthly'};
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const turn=()=>new Promise(done=>setImmediate(done));
const payload=(change={})=>{
 const now=Date.now();return {nativeAppleStartVersion:1,userId:owner,intentId:intent,requestHash:'a'.repeat(64),
 environment:'Sandbox',...plan,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+86400000).toISOString(),
 launchState:'ready',purchaseStarted:false,appAccountToken:account,...change};
};
function fixture(){
 let session={user:{id:owner},access_token:'fictional-user'};
 const calls=[],client={auth:{getSession:async()=>({data:{session}}),refreshSession:async()=>{throw Error('No automatic replay');}}};
 const options={plan,confirmed:true,fetchImpl:async(url,request)=>{calls.push({url,request});return Response.json(payload());}};
 return {client,calls,options,setSession:value=>session=value,run:()=>startApplePurchase(client,owner,options)};
}

test('native choice crosses actual Apple handler Auth configuration and once-only reservation/begin fixtures',async()=>{
 const bridge=fileURLToPath(new URL('./helpers/apple-purchase-start-bridge.py',import.meta.url));
 for(const scenario of [{},{environment:'Production'},{replay:true}]){
  const f=fixture();let receipt;
  f.options.fetchImpl=async(url,request)=>{
   f.calls.push({url,request});const parsed=new URL(url);
   receipt=JSON.parse(execFileSync('python3',[bridge],{encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},
    input:JSON.stringify({method:request.method,path:parsed.pathname+parsed.search,authorization:request.headers.Authorization,body:request.body,...scenario})}));
   return Response.json(receipt.payload,{status:receipt.status});
  };
  const value=await f.run();assert.equal(value.userId,owner);assert.equal(value.intentId,intent);
  assert.equal(value.environment,scenario.environment||'Sandbox');assert.equal(value.launchState,scenario.replay?'recovery_required':'ready');
  assert.equal(value.purchaseStarted,false);assert.equal(f.calls.length,1);assert.equal(receipt.providerCalls,0);assert.equal(receipt.ocspCalls,0);
  assert.deepEqual(receipt.rpcCalls,['hof_effective_agent_subscription','hof_get_or_create_store_account','hof_reserve_native_purchase','hof_begin_native_purchase']);
 }
});

test('single canonical POST sends explicit catalog choice and no client account price environment or commitment authority',async()=>{
 const f=fixture();const result=await f.run(),{url,request}=f.calls[0];
 assert.equal(url,'https://www.homeofferflow.com/api/create-billing-portal?scope=native_apple_purchase_start');
 assert.deepEqual(JSON.parse(request.body),{nativeAppleStartVersion:1,...plan,confirmed:true});
 assert.equal(request.method,'POST');assert.equal(request.credentials,'omit');assert.equal(request.redirect,'error');assert.equal(request.cache,'no-store');
 assert.equal(result.appAccountToken,account);assert.equal(Object.isFrozen(result),true);
});

test('projection demands exact owner choice version and lifetime while dropping private or entitlement fields',()=>{
 const base=payload();
 for(const change of [{nativeAppleStartVersion:true},{nativeAppleStartVersion:2},{userId:other},{intentId:'bad'},
  {requestHash:'A'.repeat(64)},{environment:'Live'},{billing:'annual'},{productId:'other'},
  {launchState:'paid'},{purchaseStarted:true},{appAccountToken:'bad'},{basePlanId:'monthly'},
  {createdAt:'2026-02-30T00:00:00Z'},{createdAt:'2026-12-12T25:00:00Z'},
  {createdAt:'2026-12-12T12:00:00+24:00'},{createdAt:new Date(Date.now()+10000).toISOString()},
  {expiresAt:new Date(Date.now()+1000).toISOString()}])assert.throws(()=>projectApplePurchaseStart({...base,...change},owner,plan));
 assert.doesNotMatch(JSON.stringify(projectApplePurchaseStart({...base,subscription:{status:'active'},privateKey:'PRIVATE'},owner,plan)),/subscription|PRIVATE/);
});

test('old or nearly expired ready responses cannot launch but old recovery remains visible without account tokens',()=>{
 const expires=Date.now()+290000;
 const near=payload({createdAt:new Date(expires-86400000).toISOString(),expiresAt:new Date(expires).toISOString()});
 assert.throws(()=>projectApplePurchaseStart(near,owner,plan));
 const recovery=payload({createdAt:new Date(Date.now()-172800000).toISOString(),expiresAt:new Date(Date.now()-86400000).toISOString(),launchState:'recovery_required'});
 delete recovery.appAccountToken;assert.equal(projectApplePurchaseStart(recovery,owner,plan).launchState,'recovery_required');
 assert.throws(()=>projectApplePurchaseStart({...recovery,appAccountToken:account},owner,plan));
});

test('invalid or unconfirmed choices never reach transport',async()=>{
 for(const change of [{confirmed:false},{confirmed:1},{plan:null},{plan:{...plan,billing:'weekly'}},
  {plan:{...plan,productId:'bad/sku'}},{timeoutMs:0},{timeoutMs:60001}]){
  const f=fixture();Object.assign(f.options,change);await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
});

test('missing foreign or replaced Auth never returns store launch authority',async()=>{
 for(const value of [null,{user:{id:other},access_token:'other'}]){
  const f=fixture();f.setSession(value);await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
 const f=fixture();f.options.fetchImpl=async()=>{f.setSession({user:{id:other},access_token:'other'});return Response.json(payload());};
 await assert.rejects(f.run(),error=>error.code==='account_changed');
});

test('duplicate start and recovery share the same client/owner gate',async()=>{
 const f=fixture(),pending=deferred();f.options.fetchImpl=()=>pending.promise;
 const first=f.run();await turn();await assert.rejects(f.run(),error=>error.code==='apple_start_busy');
 await assert.rejects(recoverApplePurchase(f.client,owner),error=>error.code==='apple_recovery_limited');
 pending.resolve(Response.json(payload()));await first;
});

test('recovery also excludes start while its verification is outstanding',async()=>{
 const f=fixture(),pending=deferred();
 const recovering=recoverApplePurchase(f.client,owner,{fetchImpl:()=>pending.promise});await turn();
 await assert.rejects(f.run(),error=>error.code==='apple_start_busy');
 pending.resolve(Response.json({nativeAppleRecoveryVersion:1,userId:owner,intentId:intent,environment:'Sandbox',state:'active',
  verifiedAt:new Date().toISOString(),subscription:null,purchaseStarted:false}));await recovering;
 assert.equal(f.calls.length,0);
});

test('server errors return safe recovery guidance without retry refresh or raw provider details',async()=>{
 for(const status of [401,409,429,500,503]){
  const f=fixture();let calls=0;f.options.fetchImpl=async()=>{calls++;return Response.json({error:'PRIVATE'},{status});};
  await assert.rejects(f.run(),error=>!error.message.includes('PRIVATE')&&(status!==409||error.code==='apple_start_recovery'));assert.equal(calls,1);
 }
});

test('malformed truncated or excessive response and transport failure never return a ready context',async()=>{
 for(const respond of [()=>{throw Error('PRIVATE_TOKEN');},()=>new Response('not JSON'),()=>new Response(' '.repeat(4097)),
  ()=>new Response('{}',{headers:{'content-length':'4097'}})]){
  const f=fixture();f.options.fetchImpl=async()=>respond();await assert.rejects(f.run(),error=>!error.message.includes('PRIVATE'));
 }
});

test('disposal and timeout suppress late ready data without automatic replay',async()=>{
 const f=fixture(),pending=deferred();let current=true;
 f.options.isCurrent=()=>current;f.options.fetchImpl=()=>pending.promise;
 const request=f.run();await turn();current=false;pending.resolve(Response.json(payload()));
 await assert.rejects(request,error=>error.code==='account_changed');
 const g=fixture(),late=deferred();g.options.timeoutMs=10;g.options.fetchImpl=()=>late.promise;
 await assert.rejects(g.run());late.resolve(Response.json(payload()));await turn();
});

test('timed-out Auth cannot send a purchase request when its session eventually resolves',async()=>{
 const f=fixture(),pending=deferred();f.options.timeoutMs=10;f.client.auth.getSession=()=>pending.promise;
 await assert.rejects(f.run());pending.resolve({data:{session:{user:{id:owner},access_token:'fictional-user'}}});await turn();
 assert.equal(f.calls.length,0);
});
