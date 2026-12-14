import assert from 'node:assert/strict';
import test from 'node:test';
import {createAppleStorePurchaseSession} from '../src/billing/apple-store-purchase.mjs';

test('up-front commitment selection passes its exact plan and refuses a different callback commitment',async()=>{
 const owner='cccccccc-cccc-4ccc-8ccc-cccccccccccc',account='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',intent='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 const configured=['monthly','annual'].map(billing=>({plan:'agent',billing,productId:'fixture.'+billing}));
 for(const reportedType of ['up-front','monthly']){
  let updated,request,finishes=0,checks=0;
  const sdk={purchaseUpdatedListener:fn=>{updated=fn;return {remove(){}};},purchaseErrorListener:()=>({remove(){}}),
   initConnection:async()=>true,endConnection:async()=>true,
   fetchProducts:async()=>configured.map(p=>({id:p.productId,platform:'ios',type:'subs',typeIOS:'auto-renewable-subscription',
    price:49,displayPrice:'$49',currency:'USD',subscriptionPeriodNumberIOS:'1',subscriptionPeriodUnitIOS:p.billing==='monthly'?'month':'year',
    ...(p.billing==='annual'?{pricingTermsIOS:[{billingPlanType:'up-front',billingPrice:588,billingDisplayPrice:'$588',billingPeriod:{unit:'year',value:1},
      commitmentInfo:{price:588,displayPrice:'$588',period:{unit:'year',value:1}}}]}:{})})),
   requestPurchase:async value=>{request=value;updated({id:'123456',transactionId:'123456',productId:'fixture.annual',store:'apple',storeId:'apple',
    purchaseState:'purchased',quantity:1,transactionDate:Date.now(),purchaseToken:'fixture.transaction.signature',billingPlanTypeIOS:reportedType});},
   finishTransaction:async()=>{finishes++;}};
  const session=createAppleStorePurchaseSession({sdk,userId:owner,supportsBillingPlans:true,
   loadOptions:async()=>({decision:'eligible',productsConfigured:true,products:configured}),
   start:async({plan})=>{const now=Date.now();return {nativeAppleStartVersion:1,userId:owner,intentId:intent,requestHash:'a'.repeat(64),
    environment:'Sandbox',...plan,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+86400000).toISOString(),
    launchState:'ready',purchaseStarted:false,appAccountToken:account};},
   confirm:async()=>{checks++;return {intentId:intent,environment:'Sandbox',confirmationState:'completed',state:'active',purchaseStarted:false,
    verifiedAt:new Date().toISOString(),receiptTransactionId:'123456'};},refresh:async()=>{}});
  try{
   assert.equal(await session.prepare(),true);
   const complete=await session.purchase({choiceId:'annual:0',confirmed:true});
   assert.equal(request.request.apple.billingPlanType,'up-front');assert.equal(complete,reportedType==='up-front');
   assert.equal(checks,reportedType==='up-front'?1:0);assert.equal(finishes,reportedType==='up-front'?1:0);
  }finally{await session.dispose();}
 }
});
