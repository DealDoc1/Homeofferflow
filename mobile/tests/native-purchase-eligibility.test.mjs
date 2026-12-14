import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {projectNativePurchaseEligibility,loadNativePurchaseEligibility} from '../src/api/native-purchase-eligibility.mjs';
const owner='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const payload=()=>({nativePurchaseEligibilityVersion:1,userId:owner,store:'apple',decision:'eligible',productsConfigured:true,
  products:[{plan:'agent',billing:'monthly',productId:'hof.apple.monthly'},{plan:'agent',billing:'annual',productId:'hof.apple.annual'}],
  purchaseAvailable:false,restoreAvailable:false});
function fixture(){
  let session={user:{id:owner},access_token:'fictional-token'};
  const client={auth:{getSession:async()=>({data:{session},error:null})}};
  const calls=[];
  const options={fetchImpl:async(url,request)=>{calls.push({url,request});return new Response(JSON.stringify(payload()),{status:200,headers:{'content-type':'application/json'}});},isCurrent:()=>true};
  return {client,calls,options,setSession:value=>{session=value;},run:()=>loadNativePurchaseEligibility(client,owner,'apple',options)};
}

test('actual authenticated Python handler decisions project to the native discovery contract',()=>{
  const bridge=fileURLToPath(new URL('./helpers/native-purchase-eligibility-bridge.py',import.meta.url));
  const values=JSON.parse(execFileSync('python3',[bridge],{encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));
  for(const [status,value] of Object.entries(values)){
    const result=projectNativePurchaseEligibility(value,owner,'apple');
    const expected=['active','trialing','free_admin','apple_active'].includes(status)?'has_access':
      ['past_due','incomplete','unpaid','paused','verification_required','stale_ended'].includes(status)?'billing_recovery_required':['pending','apple_pending_recovery'].includes(status)?'checkout_pending':'eligible';
    assert.equal(result.decision,expected,status);assert.equal(result.purchaseAvailable,false);assert.equal(result.restoreAvailable,false);
    assert.equal(result.appleRecoveryAvailable,['apple_recovery','apple_pending_recovery'].includes(status));
  }
});
test('optional Apple recovery capability requires exact version, boolean, store and product configuration',()=>{
  assert.equal(projectNativePurchaseEligibility(payload(),owner,'apple').appleRecoveryAvailable,false);
  const enabled={...payload(),appleRecoveryVersion:1,appleRecoveryAvailable:true};
  assert.equal(projectNativePurchaseEligibility(enabled,owner,'apple').appleRecoveryAvailable,true);
  for(const raw of [{...enabled,appleRecoveryVersion:true},{...enabled,appleRecoveryVersion:2},
    {...enabled,appleRecoveryAvailable:1},{...enabled,productsConfigured:false,products:[]},
    {...enabled,appleRecoveryVersion:undefined}])assert.throws(()=>projectNativePurchaseEligibility(raw,owner,'apple'));
  assert.throws(()=>projectNativePurchaseEligibility({...enabled,store:'google'},owner,'google'));
});
test('reader makes a bounded authenticated GET to canonical host with no account IDs or receipts in the query',async()=>{
  const f=fixture(),result=await f.run();assert.equal(result.products.length,2);assert.equal(f.calls.length,1);
  const {url,request}=f.calls[0],parsed=new URL(url);
  assert.equal(parsed.origin,'https://www.homeofferflow.com');assert.equal(parsed.pathname,'/api/create-billing-portal');
  assert.deepEqual([...parsed.searchParams], [['scope','native_purchase_eligibility'],['nativePurchaseEligibilityVersion','1'],['store','apple']]);
  assert.equal(request.method,'GET');assert.equal(request.headers.Authorization,'Bearer fictional-token');
  assert.equal(request.body,undefined);assert.equal(request.credentials,'omit');assert.equal(request.cache,'no-store');
  assert.equal(request.redirect,'error');assert.equal(result.purchaseAvailable,false);
});
test('projection drops unexpected private details, copies products and never accepts enabled billing under discovery v1',()=>{
  const raw={...payload(),privateKey:'PRIVATE',providerCustomer:'PRIVATE'};
  const result=projectNativePurchaseEligibility(raw,owner,'apple');raw.products[0].productId='changed';
  assert.equal(result.products[0].productId,'hof.apple.monthly');assert.ok(!JSON.stringify(result).includes('PRIVATE'));
  for(const field of ['purchaseAvailable','restoreAvailable'])assert.throws(()=>projectNativePurchaseEligibility({...payload(),[field]:true},owner,'apple'),error=>error.code==='native_purchase_eligibility_server_version');
});
test('old health response, wrong owner/store, malformed and conflicting product declarations cannot produce options',()=>{
  for(const raw of [{ok:true,route:'create-billing-portal'},{...payload(),userId:other},{...payload(),store:'google'},
    {...payload(),decision:'paid'},{...payload(),productsConfigured:false},{...payload(),products:[]},
    {...payload(),products:[payload().products[0],payload().products[0]]},
    {...payload(),products:[{...payload().products[0],productId:'sk_test_PRIVATE'},payload().products[1]]}]){
    assert.throws(()=>projectNativePurchaseEligibility(raw,owner,'apple'));
  }
  const missing={...payload(),productsConfigured:false,products:[]};
  assert.deepEqual(projectNativePurchaseEligibility(missing,owner,'apple').products,[]);
});
test('missing or foreign session and stale component lifetime cannot start discovery',async()=>{
  for(const mode of ['none','foreign','stale']){
    const f=fixture();if(mode==='none')f.setSession(null);else if(mode==='foreign')f.setSession({user:{id:other},access_token:'foreign'});else f.options.isCurrent=()=>false;
    await assert.rejects(f.run());assert.equal(f.calls.length,0);
  }
});
test('account changes during transport or body parsing suppress the result',async()=>{
  for(const stage of ['transport','body']){
    const f=fixture();f.options.fetchImpl=async()=>{
      if(stage==='transport')f.setSession({user:{id:other},access_token:'other'});
      return {status:200,ok:true,headers:new Headers(),text:async()=>{
        if(stage==='body')f.setSession({user:{id:other},access_token:'other'});
        return JSON.stringify(payload());
      }};
    };
    await assert.rejects(f.run(),error=>error.code==='account_changed');
  }
});
test('401 recovery is read-only, bound to the same owner and uses the refreshed token once',async()=>{
  const f=fixture();let count=0;
  f.client.auth.refreshSession=async()=>{const session={user:{id:owner},access_token:'refreshed'};f.setSession(session);return {data:{session},error:null};};
  f.options.fetchImpl=async(url,request)=>{
    f.calls.push({url,request});return ++count===1?new Response('{}',{status:401}):new Response(JSON.stringify(payload()),{status:200});
  };
  await f.run();assert.equal(f.calls.length,2);
  assert.deepEqual(f.calls.map(c=>c.request.method),['GET','GET']);assert.equal(f.calls[1].request.headers.Authorization,'Bearer refreshed');
});
test('HTTP/body/length/JSON failures are sanitized and never retry as a purchase',async()=>{
  for(const mode of ['http','length','oversize','json','network']){
    const f=fixture();f.options.fetchImpl=async(url,request)=>{
      f.calls.push({url,request});if(mode==='network')throw Error('PRIVATE_PROVIDER_URL');
      return {ok:mode!=='http',status:mode==='http'?503:200,headers:new Headers(mode==='length'?{'content-length':'99999'}:{}),
        text:async()=>mode==='oversize'?'x'.repeat(4097):'PRIVATE_INVALID_JSON'};
    };
    await assert.rejects(f.run(),error=>{assert.doesNotMatch(error.message,/PRIVATE|http|JSON|key/);return true;});
    assert.equal(f.calls.length,1);
  }
});
test('non-cancellable transport is bounded without repeating the read or changing store state',async()=>{
  const f=fixture();f.options.timeoutMs=5;f.options.fetchImpl=async(url,request)=>{
    f.calls.push({url,request});await new Promise(resolve=>setTimeout(resolve,20));return new Response(JSON.stringify(payload()),{status:200});
  };
  await assert.rejects(f.run(),error=>error.code==='native_purchase_eligibility_unavailable');assert.equal(f.calls.length,1);
});

test('pending recovery capability is optional, Apple-only, typed and dependent on saved recovery',()=>{
 const raw={...payload(),appleRecoveryVersion:1,appleRecoveryAvailable:true,applePendingRecoveryVersion:1,applePendingRecoveryAvailable:true};
 const value=projectNativePurchaseEligibility(raw,owner,'apple');assert.equal(value.applePendingRecoveryAvailable,true);assert.equal(value.applePendingRecoveryVersion,1);assert.equal(value.purchaseAvailable,false);
 assert.equal(projectNativePurchaseEligibility(payload(),owner,'apple').applePendingRecoveryAvailable,undefined);
 for(const change of [{applePendingRecoveryVersion:true},{applePendingRecoveryVersion:2},{applePendingRecoveryAvailable:1},{applePendingRecoveryAvailable:undefined},{appleRecoveryAvailable:false}])assert.throws(()=>projectNativePurchaseEligibility({...raw,...change},owner,'apple'));
 assert.throws(()=>projectNativePurchaseEligibility({...raw,store:'google'},owner,'google'));
});
