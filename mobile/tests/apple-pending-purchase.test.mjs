import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadApplePendingPurchase,projectApplePendingPurchase} from '../src/api/apple-pending-purchase.mjs';
import {claimAppleVerification} from '../src/api/apple-verification-gate.mjs';
const owner='11111111-1111-4111-8111-111111111111',other='44444444-4444-4444-8444-444444444444';
const root=fileURLToPath(new URL('../../',import.meta.url));
function actual(request){return JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./helpers/apple-pending-purchase-bridge.py',import.meta.url))],{
 cwd:root,encoding:'utf8',input:JSON.stringify(request),env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},timeout:5000}));}
const wire={method:'GET',url:'https://www.homeofferflow.com/api/create-billing-portal?scope=native_apple_pending&nativeApplePendingVersion=1',headers:{Authorization:'Bearer fictional-user'}};
const valid=actual(wire).payload;
const client=()=>({auth:{getSession:async()=>({data:{session:{access_token:'fictional-user',user:{id:owner}}}})}});

test('actual native request crosses Auth and exact owner-filtered reads without a store call',async()=>{
 let requests=0;
 const value=await loadApplePendingPurchase(client(),owner,{fetchImpl:async(url,options)=>{
  requests++;assert.equal(url,wire.url);assert.equal(options.method,'GET');assert.equal(options.cache,'no-store');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.body,undefined);
  const result=actual({url,...options});assert.equal(result.status,200);
  assert.deepEqual(result.methods,['GET','GET','GET','GET']);assert.deepEqual(result.paths,['/auth/v1/user','/rest/v1/hof_subscription_checkout_intents','/rest/v1/hof_native_purchase_reservations','/rest/v1/hof_subscription_checkout_intents']);
  return Response.json(result.payload);
 }});
 assert.equal(requests,1);assert.equal(value.state,'pending');assert.equal(value.userId,owner);assert.equal(value.purchaseStarted,false);assert.ok(Date.parse(value.expiresAt)<Date.now());assert.ok(Object.isFrozen(value));
 assert.doesNotMatch(JSON.stringify(value),/receipt|password|secret|subscription|launchState|leaseToken/);
});

test('none and unsupported attempts reveal no private context or launch permission',()=>{
 for(const state of ['none','unavailable']){
  const raw={nativeApplePendingVersion:1,userId:owner,state,purchaseStarted:false};assert.deepEqual(projectApplePendingPurchase(raw,owner),raw);
  for(const key of ['intentId','requestHash','appAccountToken','environment','productId','billing','createdAt','expiresAt','startedAt'])assert.throws(()=>projectApplePendingPurchase({...raw,[key]:valid[key]},owner));
 }
});

test('strict context types, owner, identity, hashes, dates and fixed window are required',()=>{
 for(const change of [{nativeApplePendingVersion:true},{nativeApplePendingVersion:2},{userId:other},{purchaseStarted:true},{state:'ready'},
  {intentId:'invalid'},{appAccountToken:'00000000-0000-0000-0000-000000000000'},{requestHash:'x'.repeat(64)},
  {environment:'test'},{billing:'weekly'},{productId:'bad/id'},{startedAt:'2099-01-01T00:00:00Z'},
  {createdAt:'2026-02-30T00:00:00Z'},{expiresAt:valid.createdAt},{startedAt:'2020-01-01T00:00:00Z'},{startedAt:'2026-12-12T01:00:00'},
  {createdAt:'2026-12-12T25:00:00Z'},{expiresAt:'2026-12-12T12:00:00+25:00'}])assert.throws(()=>projectApplePendingPurchase({...valid,...change},owner));
 assert.throws(()=>projectApplePendingPurchase(valid,other));
});

test('current account is checked before and after HTTP and parsing',async()=>{
 for(const at of [1,2,3]){
  const c=client();let reads=0,requests=0;c.auth.getSession=async()=>({data:{session:{access_token:'fictional-user',user:{id:++reads>=at?other:owner}}}});
  await assert.rejects(loadApplePendingPurchase(c,owner,{fetchImpl:async()=>{requests++;return Response.json(valid);}}),{code:'account_changed'});
  assert.equal(requests,at===1?0:1);
 }
});

test('stale lifetime and missing session refuse without another request',async()=>{
 let current=false,requests=0;const fetchImpl=async()=>{requests++;return Response.json(valid);};
 await assert.rejects(loadApplePendingPurchase(client(),owner,{isCurrent:()=>current,fetchImpl}),{code:'account_changed'});assert.equal(requests,0);
 const c=client();c.auth.getSession=async()=>({data:{session:null}});await assert.rejects(loadApplePendingPurchase(c,owner,{fetchImpl}),{code:'session_expired'});assert.equal(requests,0);
 current=true;await assert.rejects(loadApplePendingPurchase(client(),owner,{isCurrent:()=>current,fetchImpl:async()=>{current=false;return Response.json(valid);}}),{code:'account_changed'});
});

test('non-200, overlarge and malformed replies are sanitized and never retried',async()=>{
 const variants=[()=>Response.json({error:'PRIVATE'}, {status:401}),()=>Response.json({error:'PRIVATE'}, {status:503}),
  ()=>new Response('PRIVATE'),()=>new Response('x'.repeat(4097)),()=>new Response('{}',{headers:{'Content-Length':'4097'}}),
  ()=>new Response('{}',{headers:{'Content-Length':'-1'}}),()=>Response.json({...valid,nativeApplePendingVersion:2})];
 for(const variant of variants){let count=0;await assert.rejects(loadApplePendingPurchase(client(),owner,{fetchImpl:async()=>{count++;return variant();}}),error=>!error.message.includes('PRIVATE'));assert.equal(count,1);}
});

test('timeout returns promptly, aborts and ignores an uncancellable late result',async()=>{
 let done,signal,requests=0;const c=client();
 const pending=loadApplePendingPurchase(c,owner,{timeoutMs:10,fetchImpl:async(_,options)=>{requests++;signal=options.signal;return new Promise(resolve=>done=resolve);}});
 await assert.rejects(pending,{code:'apple_pending_unconfirmed'});assert.equal(signal.aborted,true);assert.equal(requests,1);
 done(Response.json(valid));await new Promise(resolve=>setImmediate(resolve));
 const value=await loadApplePendingPurchase(c,owner,{fetchImpl:async()=>Response.json(valid)});assert.equal(value.state,'pending');
});

test('shares the existing Apple account verification gate, then releases its read slot',async()=>{
 const c=client();const release=claimAppleVerification(c,owner,()=>Error('busy'));let requests=0;
 await assert.rejects(loadApplePendingPurchase(c,owner,{fetchImpl:async()=>{requests++;return Response.json(valid);}}),{code:'apple_pending_busy'});assert.equal(requests,0);release();
 const value=await loadApplePendingPurchase(c,owner,{fetchImpl:async()=>Response.json(valid)});assert.equal(value.state,'pending');
 const again=claimAppleVerification(c,owner,()=>Error('busy'));again();
});
