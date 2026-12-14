import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {confirmAppleQueueReceipt,projectAppleQueueConfirmation} from '../src/api/apple-queue-confirmation.mjs';
import {claimAppleVerification} from '../src/api/apple-verification-gate.mjs';
const owner='cccccccc-cccc-4ccc-8ccc-cccccccccccc',intent='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const signed='fictional.transaction.signature';
const value=(change={})=>({nativeAppleQueueConfirmationVersion:1,userId:owner,intentId:intent,receiptTransactionId:'20000000000000001',environment:'Sandbox',state:'active',verifiedAt:new Date().toISOString(),subscription:null,finishAllowed:true,purchaseStarted:false,...change});
const capability=()=>({nativePurchaseEligibilityVersion:1,userId:owner,store:'apple',decision:'eligible',productsConfigured:true,
 products:['monthly','annual'].map(billing=>({plan:'agent',billing,productId:'fixture.'+billing})),purchaseAvailable:false,restoreAvailable:false,
 appleRecoveryVersion:1,appleRecoveryAvailable:true,applePendingRecoveryVersion:1,applePendingRecoveryAvailable:true,
 appleQueueContextVersion:2,appleQueueConfirmationVersion:1,appleQueueRecoveryAvailable:true});
const withCapability=(post,read=()=>Response.json(capability()))=>async(url,options)=>options.method==='GET'?read(url,options):post(url,options);
const client=()=>({auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fictional-user'}}})}});

test('native wire crosses actual Auth/budget/Apple signatures/current status and stored proof in both environments',async t=>{
 for(const environment of ['Sandbox','Production'])for(const state of ['active','expired','revoked','superseded','billing_retry','grace_period']){
  const child=spawn('python3',[fileURLToPath(new URL('./helpers/apple-queue-confirmation-bridge.py',import.meta.url)),environment,state],{cwd:fileURLToPath(new URL('../../',import.meta.url)),env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},stdio:['pipe','pipe','pipe']});t.after(()=>child.kill());
  let errors='';child.stderr.on('data',chunk=>errors+=chunk);const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const seed=JSON.parse((await lines.next()).value);let calls=0;
  const result=await confirmAppleQueueReceipt(client(),owner,{signedTransaction:seed.signedTransaction,fetchImpl:withCapability(async(url,options)=>{
   calls++;assert.equal(options.method,'POST');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');
   const body=JSON.parse(options.body);assert.deepEqual(Object.keys(body).sort(),['nativeAppleQueueConfirmationVersion','signedTransaction']);
   const parsed=new URL(url);child.stdin.write(JSON.stringify({path:parsed.pathname+parsed.search,method:options.method,authorization:options.headers.Authorization,body:options.body})+'\n');
   const line=await lines.next();assert.equal(line.done,false,errors);const proof=JSON.parse(line.value);
   assert.equal(proof.status,200,errors);assert.equal(proof.providerCalls,1);assert.ok(proof.ocspCalls>=2);
   assert.deepEqual(proof.rpcCalls,['hof_claim_apple_purchase_recovery','hof_prepare_apple_entitlement_check','hof_apply_apple_entitlement','hof_effective_agent_subscription','hof_finish_apple_purchase_recovery']);
   return Response.json(proof.payload,{status:proof.status});
  },()=>Response.json(seed.eligibility))});
  assert.equal(calls,1);assert.equal(result.receiptTransactionId,seed.receiptTransactionId);assert.equal(result.state,state);assert.equal(result.finishAllowed,true);assert.equal(result.purchaseStarted,false);
  assert.equal(result.subscription?.status??null,environment==='Production'&&['active','grace_period'].includes(state)?'active':null);
 }
});

test('exact fresh typed owner and receipt proof are required, including persisted inactive states',()=>{
 for(const state of ['active','grace_period','expired','billing_retry','revoked','superseded'])assert.equal(projectAppleQueueConfirmation(value({state}),owner).state,state);
 for(const patch of [{nativeAppleQueueConfirmationVersion:true},{finishAllowed:1},{finishAllowed:false},{receiptTransactionId:'bad'},{receiptTransactionId:123},{userId:other},{intentId:'bad'},
  {purchaseStarted:true},{environment:'test'},{state:'unknown'},{verifiedAt:new Date(Date.now()-125000).toISOString()},{verifiedAt:'2026-02-30T12:00:00Z'}])assert.throws(()=>projectAppleQueueConfirmation(value(patch),owner));
 assert.throws(()=>projectAppleQueueConfirmation(value(),owner,other));
});

test('only optional owned intent and a bounded signed receipt are sent; private fields are stripped',async()=>{
 const raw=value({PRIVATE:'never return',appAccountToken:'never return'});let body;
 const result=await confirmAppleQueueReceipt(client(),owner,{intentId:intent,signedTransaction:signed,fetchImpl:withCapability(async(_,options)=>{body=JSON.parse(options.body);return Response.json(raw);})});
 assert.deepEqual(body,{nativeAppleQueueConfirmationVersion:1,intentId:intent,signedTransaction:signed});assert.equal(result.PRIVATE,undefined);assert.equal(result.appAccountToken,undefined);
 let calls=0;for(const options of [{intentId:'bad'},{signedTransaction:'bad'},{signedTransaction:'x'.repeat(32769)}])await assert.rejects(confirmAppleQueueReceipt(client(),owner,{signedTransaction:signed,...options,fetchImpl:withCapability(async()=>{calls++;})}));assert.equal(calls,0);
});

test('current owner is checked around each response; stale or missing sessions never produce proof',async()=>{
 for(const at of [1,2,3]){let reads=0,calls=0;const c=client();c.auth.getSession=async()=>({data:{session:{user:{id:++reads>=at?other:owner},access_token:'fictional-user'}}});
  await assert.rejects(confirmAppleQueueReceipt(c,owner,{signedTransaction:signed,fetchImpl:withCapability(async()=>{calls++;return Response.json(value());})}),{code:'account_changed'});assert.equal(calls,0);}
 const c=client();c.auth.getSession=async()=>({data:{session:null}});await assert.rejects(confirmAppleQueueReceipt(c,owner,{signedTransaction:signed}),{code:'session_expired'});
});

test('HTTP failures, malformed or oversized responses never retry or leak private provider messages',async()=>{
 for(const response of [()=>Response.json({error:'PRIVATE'},{status:401}),()=>Response.json({error:'PRIVATE'},{status:409}),()=>Response.json({error:'PRIVATE'},{status:429}),()=>Response.json({error:'PRIVATE'},{status:503}),()=>new Response('PRIVATE'),()=>new Response('x'.repeat(4097)),()=>new Response('{}',{headers:{'Content-Length':'4097'}})]){
  let calls=0;await assert.rejects(confirmAppleQueueReceipt(client(),owner,{signedTransaction:signed,fetchImpl:withCapability(async()=>{calls++;return response();})}),error=>!error.message.includes('PRIVATE'));assert.equal(calls,1);
 }
});

test('timeout aborts and ignores late proof while the shared verification gate prevents overlap',async()=>{
 let resolve,signal;const c=client();const pending=confirmAppleQueueReceipt(c,owner,{signedTransaction:signed,timeoutMs:10,fetchImpl:withCapability(async(_,options)=>{signal=options.signal;return new Promise(done=>resolve=done);})});
 await assert.rejects(confirmAppleQueueReceipt(c,owner,{signedTransaction:signed}),{code:'apple_queue_limited'});
 await assert.rejects(pending,{code:'apple_queue_unconfirmed'});assert.equal(signal.aborted,true);resolve(Response.json(value()));await new Promise(done=>setImmediate(done));
 const release=claimAppleVerification(c,owner,()=>Error('busy'));release();
});

test('missing, old or unsupported discovery never submits a receipt POST',async()=>{
 for(const raw of [{ok:true},{...capability(),appleQueueRecoveryAvailable:false},{...capability(),appleQueueContextVersion:3}]){
  const methods=[];await assert.rejects(confirmAppleQueueReceipt(client(),owner,{signedTransaction:signed,fetchImpl:async(_,options)=>{methods.push(options.method);return Response.json(raw);}}));assert.deepEqual(methods,['GET']);
 }
 let changed=false;const c=client();c.auth.getSession=async()=>({data:{session:{user:{id:changed?other:owner},access_token:'fictional-user'}}});
 await assert.rejects(confirmAppleQueueReceipt(c,owner,{signedTransaction:signed,fetchImpl:withCapability(async()=>{changed=true;return Response.json(value());})}),{code:'account_changed'});
});
