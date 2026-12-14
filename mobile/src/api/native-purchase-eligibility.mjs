import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError,fetchWithSessionRecovery} from '../auth/session-recovery-fetch.mjs';

const ownerId = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
  && value !== '00000000-0000-0000-0000-000000000000';
const stores = ['apple','google'];
const unavailable = (code='native_purchase_eligibility_unavailable') => Object.assign(new Error(
  code === 'native_purchase_eligibility_server_version'
    ? 'App subscription options are not available in this version yet.'
    : 'App subscription options could not be checked. Try again.'), {code});
const productId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/.test(value)
  && !/^(?:sk_live_|sk_test_|rk_live_|rk_test_|whsec_|sb_secret_|eyJ|price_)/.test(value);

export function projectNativePurchaseEligibility(value,userId,store,version=1) {
  if (![1,2].includes(version) || version===2&&store!=='google' || value?.nativePurchaseEligibilityVersion !== version) throw unavailable('native_purchase_eligibility_server_version');
  if (!ownerId(userId) || !stores.includes(store) || value.userId !== userId || value.store !== store
      || !['eligible','has_access','billing_recovery_required','checkout_pending'].includes(value.decision)
      || typeof value.productsConfigured !== 'boolean' || !Array.isArray(value.products)
      || value.products.length !== (value.productsConfigured ? 2 : 0)) throw unavailable();
  // Version 1 is discovery only. Configuration alone cannot enable billing.
  if (value.purchaseAvailable !== false || value.restoreAvailable !== false) throw unavailable('native_purchase_eligibility_server_version');
  let appleRecoveryAvailable=false;
  if (value.appleRecoveryAvailable!==undefined || value.appleRecoveryVersion!==undefined) {
    if (store!=='apple' || value.appleRecoveryVersion!==1 || typeof value.appleRecoveryAvailable!=='boolean'
        || value.appleRecoveryAvailable && !value.productsConfigured) throw unavailable('native_purchase_eligibility_server_version');
    appleRecoveryAvailable=value.appleRecoveryAvailable;
  }
  let pendingCapability={};
  if(value.applePendingRecoveryAvailable!==undefined||value.applePendingRecoveryVersion!==undefined){
    if(store!=='apple'||version!==1||value.applePendingRecoveryVersion!==1||typeof value.applePendingRecoveryAvailable!=='boolean'
      ||value.applePendingRecoveryAvailable&&(!value.productsConfigured||!appleRecoveryAvailable))throw unavailable('native_purchase_eligibility_server_version');
    pendingCapability={applePendingRecoveryVersion:1,applePendingRecoveryAvailable:value.applePendingRecoveryAvailable};
  }
  let queueCapability={};
  if(['appleQueueContextVersion','appleQueueConfirmationVersion','appleQueueRecoveryAvailable'].some(key=>value[key]!==undefined)){
    if(store!=='apple'||version!==1||value.appleQueueContextVersion!==2||value.appleQueueConfirmationVersion!==1
      ||typeof value.appleQueueRecoveryAvailable!=='boolean'||value.appleQueueRecoveryAvailable&&(!value.productsConfigured||!pendingCapability.applePendingRecoveryAvailable))throw unavailable('native_purchase_eligibility_server_version');
    queueCapability={appleQueueContextVersion:2,appleQueueConfirmationVersion:1,appleQueueRecoveryAvailable:value.appleQueueRecoveryAvailable};
  }
  let googleRecoveryAvailable=false;
  if (value.googleRecoveryAvailable!==undefined || value.googleRecoveryVersion!==undefined) {
    if (version!==2 || store!=='google' || value.googleRecoveryVersion!==1 || typeof value.googleRecoveryAvailable!=='boolean'
      || value.googleRecoveryAvailable&&!value.productsConfigured) throw unavailable('native_purchase_eligibility_server_version');
    googleRecoveryAvailable=value.googleRecoveryAvailable;
  }
  const ids=new Set(),cycles=new Set();
  const products=value.products.map(row=>{
    if (!row || row.plan !== 'agent' || !['monthly','annual'].includes(row.billing)
        || !productId(row.productId) || (version===1&&ids.has(row.productId)) || cycles.has(row.billing)) throw unavailable();
    const key=version===2?row.productId+':'+row.basePlanId:row.productId;
    if(version===2&&(!/^[a-z0-9][a-z0-9_.]{0,39}$/.test(row.productId)
      ||typeof row.basePlanId!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(row.basePlanId)||ids.has(key)))throw unavailable();
    ids.add(key);cycles.add(row.billing);
    return {plan:'agent',billing:row.billing,productId:row.productId,...(version===2?{basePlanId:row.basePlanId}:{})};
  });
  return {store,decision:value.decision,productsConfigured:value.productsConfigured,products,
    purchaseAvailable:false,restoreAvailable:false,appleRecoveryAvailable,...pendingCapability,...queueCapability,...(version===2?{googleRecoveryAvailable}:{})};
}

export async function loadNativePurchaseEligibility(client,userId,store,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=30000,version=1}={}) {
  if (![1,2].includes(version)||version===2&&store!=='google'||!ownerId(userId) || !stores.includes(store) || !client?.auth?.getSession
      || typeof isCurrent !== 'function' || !Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 30000) throw unavailable();
  const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer;
  const check=()=>{
    if (!isCurrent()) throw accountChangedError();
    if (controller.signal.aborted || Date.now() >= deadlineAt) throw unavailable();
  };
  const auth=async()=>{
    check();const value=await client.auth.getSession();check();
    if (value?.error || !value?.data?.session?.access_token) throw sessionExpiredError();
    if (value.data.session.user?.id !== userId) throw accountChangedError();
    return value.data.session.access_token;
  };
  const work=(async()=>{
    const accessToken=await auth();
    const query=new URLSearchParams({scope:'native_purchase_eligibility',nativePurchaseEligibilityVersion:String(version),store});
    // Old servers return harmless GET health JSON, never a billing-portal POST.
    const response=await fetchWithSessionRecovery({fetchImpl,url:HOME_OFFER_FLOW_ORIGIN+'/api/create-billing-portal?'+query,
      accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt,
      request:{method: 'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json'}}});
    check();await auth();
    if (response.status === 401) throw sessionExpiredError();
    if (!response.ok) throw unavailable();
    const length=response.headers?.get?.('content-length');
    if (length !== null && length !== undefined && (!/^\d+$/.test(length) || Number(length)>4096)) throw unavailable();
    const body=await response.text();check();
    if (body.length>4096) throw unavailable();
    const value=JSON.parse(body);await auth();check();
    return projectNativePurchaseEligibility(value,userId,store,version);
  })();
  try {
    return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{
      controller.abort();reject(unavailable());
    },timeoutMs);})]);
  } catch (error) {
    if (error?.code === 'account_changed') throw accountChangedError();
    if (error?.code === 'session_expired') throw sessionExpiredError();
    if (error?.code === 'native_purchase_eligibility_server_version') throw unavailable(error.code);
    throw unavailable();
  } finally {clearTimeout(timer);controller.abort();}
}
