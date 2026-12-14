import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {startGooglePurchase,projectGooglePurchaseStart} from '../src/api/google-purchase-start.mjs';
import {claimGoogleVerification} from '../src/api/google-verification-gate.mjs';

const owner='cccccccc-cccc-4ccc-8ccc-cccccccccccc',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const account='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',intent='ffffffff-ffff-4fff-8fff-ffffffffffff';
const plan={billing:'monthly',productId:'hof.google.monthly',basePlanId:'monthly'};
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const payload=(change={})=>{
 const now=Date.now();
 return {nativeGoogleStartVersion:1,userId:owner,intentId:intent,requestHash:'a'.repeat(64),
  environment:'Production',...plan,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+86400000).toISOString(),
  launchState:'ready',purchaseStarted:false,appAccountToken:account,...change};
};
function fixture(){
 let session={user:{id:owner},access_token:'fictional-user'};
 const calls=[],client={auth:{getSession:async()=>({data:{session}}),refreshSession:async()=>{throw Error('No replay');}}};
 const options={plan,confirmed:true,fetchImpl:async(url,request)=>{calls.push({url,request});return Response.json(payload());}};
 return {calls,client,options,setSession:value=>session=value,run:()=>startGooglePurchase(client,owner,options)};
}

test('native selection traverses real handler/Auth/coordinator in Production Sandbox and replay fixtures',async()=>{
 const bridge=fileURLToPath(new URL('./helpers/google-purchase-start-bridge.py',import.meta.url));
 for(const scenario of [{},{environment:'Sandbox'},{replay:true}]){
  const f=fixture();let receipt;
  f.options.fetchImpl=async(url,request)=>{
   f.calls.push({url,request});const parsed=new URL(url);
   receipt=JSON.parse(execFileSync('python3',[bridge],{encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},
    input:JSON.stringify({method:request.method,path:parsed.pathname+parsed.search,authorization:request.headers.Authorization,
     body:request.body,...scenario})}));
   return Response.json(receipt.payload,{status:receipt.status});
  };
  const value=await f.run();assert.equal(value.userId,owner);assert.equal(value.intentId,intent);
  assert.equal(value.launchState,scenario.replay?'recovery_required':'ready');
  assert.equal(value.environment,scenario.environment||'Production');assert.equal(value.purchaseStarted,false);
  assert.equal(f.calls.length,1);assert.equal(receipt.providerCalls,0);
  assert.deepEqual(receipt.rpcCalls,['hof_effective_agent_subscription','hof_get_or_create_store_account','hof_reserve_google_purchase_v2','hof_begin_native_purchase']);
 }
});

test('one exact confirmed choice POST to canonical origin without client ownership or price authority',async()=>{
 const f=fixture();const value=await f.run();const {url,request}=f.calls[0];
 assert.equal(url,'https://www.homeofferflow.com/api/create-billing-portal?scope=native_google_purchase_start');
 assert.deepEqual(JSON.parse(request.body),{nativeGoogleStartVersion:1,...plan,confirmed:true});
 assert.equal(request.method,'POST');assert.equal(request.credentials,'omit');assert.equal(request.redirect,'error');
 assert.equal(request.cache,'no-store');assert.equal(request.headers.Authorization,'Bearer fictional-user');
 assert.equal(value.appAccountToken,account);assert.equal(Object.isFrozen(value),true);
});

test('projection requires matching owner choice and exact fresh reservation without inferring paid access',()=>{
 const base=payload();
 for(const change of [{nativeGoogleStartVersion:true},{nativeGoogleStartVersion:2},{userId:other},{intentId:'bad'},
  {requestHash:'A'.repeat(64)},{environment:'Live'},{purchaseStarted:true},{billing:'annual'},
  {productId:'hof.other'},{basePlanId:'annual'},{launchState:'paid'},{appAccountToken:'bad'},
  {createdAt:'2026-12-12'},{createdAt:new Date(Date.now()+10000).toISOString()},
  {expiresAt:new Date(Date.now()+10000).toISOString()}])assert.throws(()=>projectGooglePurchaseStart({...base,...change},owner,plan));
 const result=projectGooglePurchaseStart({...base,subscription:{status:'active'},privateKey:'PRIVATE',leaseToken:'PRIVATE'},owner,plan);
 assert.doesNotMatch(JSON.stringify(result),/subscription|PRIVATE|leaseToken/);
});

test('expired started recovery remains recoverable but never returns a launch account token',()=>{
 const base=payload({createdAt:new Date(Date.now()-172800000).toISOString(),expiresAt:new Date(Date.now()-86400000).toISOString(),
  launchState:'recovery_required'});delete base.appAccountToken;
 assert.equal(projectGooglePurchaseStart(base,owner,plan).launchState,'recovery_required');
 assert.throws(()=>projectGooglePurchaseStart({...base,appAccountToken:account},owner,plan));
 assert.throws(()=>projectGooglePurchaseStart({...base,launchState:'ready',appAccountToken:account},owner,plan));
});

test('near-expiry ready response is refused even with a coherent twenty-four-hour lifetime',()=>{
 const expires=Date.now()+290000;
 assert.throws(()=>projectGooglePurchaseStart(payload({createdAt:new Date(expires-86400000).toISOString(),expiresAt:new Date(expires).toISOString()}),owner,plan));
});

test('invalid plans or missing explicit confirmation never reach transport',async()=>{
 for(const change of [{confirmed:false},{confirmed:1},{plan:{...plan,billing:'weekly'}},{plan:{...plan,basePlanId:''}},
  {plan:{...plan,productId:'bad/sku'}},{plan:null},{timeoutMs:0},{timeoutMs:60001}]){
  const f=fixture();Object.assign(f.options,change);await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
});

test('missing or changed Auth session prevents the start request',async()=>{
 for(const session of [null,{user:{id:other},access_token:'fictional-user'}]){
  const f=fixture();f.setSession(session);await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
});

test('account replacement after server response suppresses launch data',async()=>{
 const f=fixture();f.options.fetchImpl=async()=>{f.setSession({user:{id:other},access_token:'other'});return Response.json(payload());};
 await assert.rejects(f.run(),error=>error.code==='account_changed');
});

test('disposed screen callback suppresses late response data',async()=>{
 const f=fixture();let current=true;const pending=deferred();
 f.options.isCurrent=()=>current;f.options.fetchImpl=()=>pending.promise;
 const request=f.run();await new Promise(done=>setImmediate(done));current=false;pending.resolve(Response.json(payload()));
 await assert.rejects(request,error=>error.code==='account_changed');
});

test('start shares the owner gate with receipt confirmation and recovery',async()=>{
 const f=fixture(),pending=deferred();f.options.fetchImpl=()=>pending.promise;
 const first=f.run();await new Promise(done=>setImmediate(done));
 await assert.rejects(f.run(),error=>error.code==='google_start_busy');
 assert.throws(()=>claimGoogleVerification(f.client,owner,()=>Error('BUSY')),/BUSY/);
 pending.resolve(Response.json(payload()));await first;
 const release=claimGoogleVerification(f.client,owner,()=>Error('BUSY'));release();
});

test('server failures never retry refresh or accept raw private error details',async()=>{
 for(const status of [401,409,429,500,503]){
  const f=fixture();let calls=0;f.options.fetchImpl=async()=>{calls++;return Response.json({error:'PRIVATE'}, {status});};
  await assert.rejects(f.run(),error=>!error.message.includes('PRIVATE')&&(status!==409||error.code==='google_start_recovery'));
  assert.equal(calls,1);
 }
});

test('unavailable transport malformed JSON and oversized responses fail closed',async()=>{
 for(const respond of [()=>{throw Error('PRIVATE_TOKEN');},()=>new Response('not JSON'),
  ()=>new Response(' '.repeat(4097)),()=>new Response('{}',{headers:{'content-length':'4097'}})]){
  const f=fixture();f.options.fetchImpl=async()=>respond();await assert.rejects(f.run(),error=>!error.message.includes('PRIVATE'));
 }
});

test('timeout produces no automatic replay and never exposes a late ready response',async()=>{
 const f=fixture(),pending=deferred();let calls=0;
 f.options.timeoutMs=10;f.options.fetchImpl=()=>{calls++;return pending.promise;};
 await assert.rejects(f.run());assert.equal(calls,1);
 pending.resolve(Response.json(payload()));await new Promise(done=>setImmediate(done));assert.equal(calls,1);
});

test('pending Auth times out before any purchase start and cannot post after resolving',async()=>{
 const f=fixture(),pending=deferred();f.options.timeoutMs=10;f.client.auth.getSession=()=>pending.promise;
 await assert.rejects(f.run());pending.resolve({data:{session:{user:{id:owner},access_token:'fictional-user'}}});
 await new Promise(done=>setImmediate(done));assert.equal(f.calls.length,0);
});
