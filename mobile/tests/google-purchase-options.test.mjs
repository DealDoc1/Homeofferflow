import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {projectNativePurchaseEligibility,loadNativePurchaseEligibility} from '../src/api/native-purchase-eligibility.mjs';
const owner='11111111-1111-4111-8111-111111111111';
const payload=()=>({nativePurchaseEligibilityVersion:2,userId:owner,store:'google',decision:'eligible',productsConfigured:true,
 products:[{plan:'agent',billing:'monthly',productId:'hof.subscription',basePlanId:'monthly'},
 {plan:'agent',billing:'annual',productId:'hof.subscription',basePlanId:'annual'}],purchaseAvailable:false,restoreAvailable:false,
 googleRecoveryVersion:1,googleRecoveryAvailable:true});
test('actual Python v2 handler and shared Google product/base plans project with exact recovery capability',()=>{
 const values=JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./helpers/google-purchase-options-bridge.py',import.meta.url))],
 {encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));
 for(const [name,value] of Object.entries(values)){
  const result=projectNativePurchaseEligibility(value,owner,'google',2);
  assert.equal(result.googleRecoveryAvailable,name!=='disabled');assert.equal(result.purchaseAvailable,false);assert.equal(result.restoreAvailable,false);
  assert.equal(new Set(result.products.map(r=>r.productId)).size,1);assert.equal(new Set(result.products.map(r=>r.basePlanId)).size,2);
 }
});
test('v1 defaults remain strict; Google v2 is explicit and does not accept enabled billing or Apple recovery',()=>{
 assert.throws(()=>projectNativePurchaseEligibility(payload(),owner,'google'));
 assert.throws(()=>projectNativePurchaseEligibility(payload(),owner,'apple',2));
 for(const change of [{purchaseAvailable:true},{restoreAvailable:true},{googleRecoveryVersion:true},{googleRecoveryVersion:2},
  {googleRecoveryAvailable:1},{productsConfigured:false,products:[]},{appleRecoveryAvailable:true,appleRecoveryVersion:1}])
  assert.throws(()=>projectNativePurchaseEligibility({...payload(),...change},owner,'google',2));
});
test('duplicate pairs, bad base plan/product, wrong owner and cadence are rejected',()=>{
 for(const [key,value] of [['basePlanId','monthly'],['basePlanId','Bad'],['basePlanId',''],['productId','sk_test_private'],['productId','Uppercase'],['billing','monthly']]){
  const raw=payload();raw.products[1][key]=value;assert.throws(()=>projectNativePurchaseEligibility(raw,owner,'google',2));
 }
 assert.throws(()=>projectNativePurchaseEligibility({...payload(),userId:'22222222-2222-4222-8222-222222222222'},owner,'google',2));
});
test('explicit v2 reader requests only read-only discovery, with authenticated owner/lifetime checks',async()=>{
 const calls=[],client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fictional'}}})}};
 const result=await loadNativePurchaseEligibility(client,owner,'google',{version:2,fetchImpl:async(url,request)=>{
  calls.push({url,request});return new Response(JSON.stringify(payload()));}});
 assert.equal(result.googleRecoveryAvailable,true);assert.equal(calls.length,1);
 const parsed=new URL(calls[0].url);assert.equal(parsed.searchParams.get('nativePurchaseEligibilityVersion'),'2');
 assert.equal(parsed.searchParams.get('store'),'google');assert.equal(calls[0].request.method,'GET');assert.equal(calls[0].request.body,undefined);
});
