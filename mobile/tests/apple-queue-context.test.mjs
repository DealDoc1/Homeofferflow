import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadApplePendingPurchase,projectAppleQueueContext} from '../src/api/apple-pending-purchase.mjs';
import {projectNativePurchaseEligibility} from '../src/api/native-purchase-eligibility.mjs';
const owner='11111111-1111-4111-8111-111111111111';
const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fictional-user'}}})}};
const bridge=wire=>JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./helpers/apple-queue-context-bridge.py',import.meta.url))],{
 cwd:fileURLToPath(new URL('../../',import.meta.url)),input:JSON.stringify(wire),encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},timeout:5000}));
const seed=bridge({url:'https://www.homeofferflow.com/api/create-billing-portal?scope=native_apple_pending&nativeApplePendingVersion=2',method:'GET',headers:{Authorization:'Bearer fictional-user'}}).payload;

test('actual version2 native GET returns only owned closed-context matching hints',async()=>{
 let calls=0;const value=await loadApplePendingPurchase(client,owner,{version:2,fetchImpl:async(url,options)=>{
  calls++;assert.equal(options.method,'GET');assert.equal(options.body,undefined);assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
  assert.equal(new URL(url).searchParams.get('nativeApplePendingVersion'),'2');const result=bridge({url,...options});assert.equal(result.status,200);assert.deepEqual(result.methods,Array(9).fill('GET'));return Response.json(result.payload);
 }});assert.equal(calls,1);assert.equal(value.state,'owned');assert.equal(value.originalTransactionId,seed.originalTransactionId);assert.equal(value.purchaseStarted,false);
 assert.equal(value.products.length,2);assert.ok(Object.isFrozen(value));assert.ok(Object.isFrozen(value.products));assert.ok(Object.isFrozen(value.products[0]));assert.equal(value.finishAllowed,undefined);assert.equal(value.subscription,undefined);
});

test('version1 and2 are explicit, with exact originals, catalog pairing and no hidden hints for empty states',()=>{
 for(const change of [{nativeApplePendingVersion:1},{originalTransactionId:'bad'},{products:[]},{products:[seed.products[0],seed.products[0]]},{productId:'unknown.sku'},
  {state:'none'},{state:'unavailable'},{state:'pending'}])assert.throws(()=>projectAppleQueueContext({...seed,...change},owner));
 for(const state of ['none','unavailable']){
  const value=projectAppleQueueContext({nativeApplePendingVersion:2,userId:owner,state,purchaseStarted:false},owner);assert.equal(value.state,state);assert.equal(value.originalTransactionId,undefined);
 }
 const pending={...seed,state:'pending'};delete pending.products;delete pending.originalTransactionId;assert.equal(projectAppleQueueContext(pending,owner).state,'pending');
});

test('queue recovery capability requires exact three-field protocol and existing pending support',()=>{
 const raw={nativePurchaseEligibilityVersion:1,userId:owner,store:'apple',decision:'eligible',productsConfigured:true,products:seed.products,purchaseAvailable:false,restoreAvailable:false,
  appleRecoveryVersion:1,appleRecoveryAvailable:true,applePendingRecoveryVersion:1,applePendingRecoveryAvailable:true,
  appleQueueContextVersion:2,appleQueueConfirmationVersion:1,appleQueueRecoveryAvailable:true};
 const value=projectNativePurchaseEligibility(raw,owner,'apple');assert.equal(value.appleQueueRecoveryAvailable,true);assert.equal(value.purchaseAvailable,false);
 for(const change of [{appleQueueContextVersion:true},{appleQueueContextVersion:1},{appleQueueConfirmationVersion:2},{appleQueueRecoveryAvailable:1},{applePendingRecoveryAvailable:false},{store:'google'}])assert.throws(()=>projectNativePurchaseEligibility({...raw,...change},owner,change.store||'apple'));
});
