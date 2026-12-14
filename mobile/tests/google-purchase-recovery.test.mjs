import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {recoverGooglePurchase,projectGooglePurchaseRecovery} from '../src/api/google-purchase-recovery.mjs';
const owner='cccccccc-cccc-4ccc-8ccc-cccccccccccc',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const intent='ffffffff-ffff-4fff-8fff-ffffffffffff';
const payload=()=>({nativeGoogleRecoveryVersion:1,userId:owner,intentId:intent,environment:'Sandbox',state:'active',
 verifiedAt:new Date().toISOString(),subscription:null,purchaseStarted:false});
function fixture(){
 let session={user:{id:owner},access_token:'fictional-user'};
 const calls=[],client={auth:{getSession:async()=>({data:{session}}),refreshSession:async()=>{throw Error('Must not replay');}}};
 const options={fetchImpl:async(url,request)=>{calls.push({url,request});return new Response(JSON.stringify(payload()));}};
 return {client,calls,options,setSession:value=>session=value,run:()=>recoverGooglePurchase(client,owner,options)};
}
test('fresh-install and exact-intent native requests traverse actual Auth/RPC and official Google OAuth handlers',async()=>{
 const bridge=fileURLToPath(new URL('./helpers/google-purchase-recovery-bridge.py',import.meta.url));
 for(const environment of ['Sandbox','Production'])for(const saved of [false,true]){
  const f=fixture();if(saved)f.options.intentId=intent;
  f.options.fetchImpl=async(url,request)=>{
   f.calls.push({url,request});const parsed=new URL(url);
   const value=JSON.parse(execFileSync('python3',[bridge],{encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},
    input:JSON.stringify({path:parsed.pathname+parsed.search,method:request.method,body:request.body,authorization:request.headers.Authorization,environment})}));
   assert.equal(value.providerCalls,6);assert.equal(value.rpcCalls.length,8);
   return new Response(JSON.stringify(value.payload),{status:value.status});
  };
  const value=await f.run();assert.equal(value.environment,environment);assert.equal(value.purchaseStarted,false);
  assert.equal(value.subscription?.status??null,environment==='Production'?'active':null);
  assert.equal(f.calls.length,1);assert.equal(value.intentId,intent);
 }
});
test('canonical POST sends only version and optional intent; no browser, cookies, provider identity or retry',async()=>{
 for(const saved of [false,true]){
  const f=fixture();if(saved)f.options.intentId=intent;await f.run();
  const {url,request}=f.calls[0];assert.equal(url,'https://www.homeofferflow.com/api/create-billing-portal?scope=native_google_recovery');
  assert.deepEqual(JSON.parse(request.body),saved?{nativeGoogleRecoveryVersion:1,intentId:intent}:{nativeGoogleRecoveryVersion:1});
  assert.equal(request.method,'POST');assert.equal(request.redirect,'error');assert.equal(request.credentials,'omit');assert.equal(request.cache,'no-store');
  assert.equal(request.headers.Authorization,'Bearer fictional-user');assert.equal(f.calls.length,1);
 }
});
test('projection drops private values and never infers access from an active Sandbox receipt',()=>{
 const source={...payload(),originalTransactionId:'PRIVATE',leaseToken:'PRIVATE'};
 assert.equal(projectGooglePurchaseRecovery(source,owner).subscription,null);
 assert.doesNotMatch(JSON.stringify(projectGooglePurchaseRecovery(source,owner)),/PRIVATE/);
 const row={role:'agent',plan:'agent_starter_monthly',status:'active',packet_limit:10,trial_ends_at:null,
  current_period_end:'2027-01-01T12:00:00+00:00',cancel_at_period_end:false,cancel_at:null,providerId:'PRIVATE'};
 const projected=projectGooglePurchaseRecovery({...payload(),subscription:row},owner,intent);
 row.status='canceled';assert.equal(projected.subscription.status,'active');assert.doesNotMatch(JSON.stringify(projected),/PRIVATE/);
});
test('wrong owner/intent/version, invalid proof dates and malformed subscription cannot become recovered status',()=>{
 for(const changes of [{userId:other},{intentId:other},{nativeGoogleRecoveryVersion:true},{purchaseStarted:true},
  {environment:'Other'},{state:'paid'},{verifiedAt:'2026-02-30T12:00:00Z'},{verifiedAt:'2026-12-10T25:00:00Z'},
  {verifiedAt:'2026-12-10T12:00:00+24:00'},{subscription:{}},{subscription:undefined}])
  assert.throws(()=>projectGooglePurchaseRecovery({...payload(),...changes},owner,intent));
 assert.throws(()=>projectGooglePurchaseRecovery({ok:true},owner),error=>error.code==='google_recovery_server_version');
});
test('missing/foreign sessions and stale lifetime prevent transport',async()=>{
 for(const mode of ['missing','foreign','stale']){
  const f=fixture();if(mode==='missing')f.setSession(null);if(mode==='foreign')f.setSession({user:{id:other},access_token:'foreign'});if(mode==='stale')f.options.isCurrent=()=>false;
  await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
});
test('invalid identity, intent or timeout and a hung session stop before HTTP',async()=>{
 for(const options of [{intentId:null},{intentId:'bad'},{timeoutMs:0},{timeoutMs:190001},{timeoutMs:NaN}]){
  const f=fixture();Object.assign(f.options,options);await assert.rejects(f.run());assert.equal(f.calls.length,0);
 }
 const f=fixture();f.options.timeoutMs=5;f.client.auth.getSession=async()=>new Promise(()=>{});
 await assert.rejects(f.run());assert.equal(f.calls.length,0);
});
test('401,429,409,503 and network failures are sanitized and never replayed or refresh sign-in automatically',async()=>{
 for(const status of [401,429,409,503,'network']){
  const f=fixture();let count=0;f.options.fetchImpl=async()=>{count++;if(status==='network')throw Error('PRIVATE');return new Response('PRIVATE',{status});};
  await assert.rejects(f.run(),error=>{assert.doesNotMatch(error.message,/PRIVATE/);return true;});assert.equal(count,1);
 }
});
test('same-owner concurrent requests coalesce by refusal before another server verification slot',async()=>{
 const f=fixture();let release,entered;
 const started=new Promise(resolve=>entered=resolve);
 f.options.fetchImpl=async()=>{entered();return new Promise(resolve=>release=()=>resolve(new Response(JSON.stringify(payload()))));};
 const first=f.run();await started;
 await assert.rejects(f.run(),error=>error.code==='google_recovery_limited');release();await first;
 f.options.fetchImpl=async()=>new Response(JSON.stringify(payload()));await f.run();
});
test('account change during transport or body parse suppresses result',async()=>{
 for(const stage of ['transport','body']){
  const f=fixture();f.options.fetchImpl=async()=>{
   if(stage==='transport')f.setSession({user:{id:other},access_token:'foreign'});
   return {status:200,ok:true,headers:new Headers(),text:async()=>{if(stage==='body')f.setSession({user:{id:other},access_token:'foreign'});return JSON.stringify(payload());}};
  };
  await assert.rejects(f.run(),error=>error.code==='account_changed');
 }
});
test('bad lengths, malformed or oversized body, old health JSON and late responses remain unconfirmed',async()=>{
 for(const mode of ['length','body','json','health','late']){
  const f=fixture();if(mode==='late')f.options.timeoutMs=5;
  f.options.fetchImpl=async()=>{
   if(mode==='late')await new Promise(resolve=>setTimeout(resolve,20));
   return {status:200,ok:true,headers:new Headers(mode==='length'?{'content-length':'4097'}:{}),
    text:async()=>mode==='body'?'x'.repeat(4097):mode==='json'?'PRIVATE':JSON.stringify(mode==='health'?{ok:true}:payload())};
  };
  await assert.rejects(f.run(),error=>!error.message.includes('PRIVATE'));
 }
});

test('expired cached or future verification receipts are rejected without inferring paid access',()=>{
 for(const verifiedAt of [new Date(Date.now()-241000).toISOString(),new Date(Date.now()+6000).toISOString()])
  assert.throws(()=>projectGooglePurchaseRecovery({...payload(),verifiedAt},owner));
 for(const state of ['pending','active','paused','grace_period','on_hold','canceled','expired','pending_canceled'])
  assert.equal(projectGooglePurchaseRecovery({...payload(),state},owner).state,state);
});
