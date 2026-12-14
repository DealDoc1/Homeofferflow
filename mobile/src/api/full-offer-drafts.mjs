import { normalizeOfferMoney } from '../shared/offer-money.cjs';
import { accountChangedError, fetchWithSessionRecovery, sessionExpiredError } from '../auth/session-recovery-fetch.mjs';
import { HOME_OFFER_FLOW_ORIGIN } from '../config/service-origin.mjs';
import { createWebOfferRules, WEB_REUSABLE_TERM_KEYS } from '../interview/web-offer-rules.generated.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const {cleanOfferDraftData}=createWebOfferRules({});
const PRIVATE=new Set(['__proto__','constructor','prototype','user_id','backend_saved','status','uploadedDisclosureDocs','uploadedDocs','transactionTracking','signwell','signwellDocumentId','signwellStatus','signwell_document_id','signwell_status','generatedAt','generated_at','packetGeneratedAt','packetGenerationError','packetGenerationFailedAt','packetGenerationFailureCategory','signwellLastStatusRefresh','signwellRecipientStatuses','signingUrl','signing_url','embeddedSigningUrl','embedded_signing_url','recipients']);
const READ_ERROR='This offer could not be loaded. Refresh your offers and try again.';
const UNCONFIRMED='The draft save could not be confirmed. Your entries are still here. Retry to recover the same draft.';
const SAFE={invalid_draft:'Check the offer amounts and buyer names before saving.',empty_draft:'Add a property address, buyer name, or offer price before saving.',offer_prepared:'This offer already has a prepared packet. Make a copy to change its terms.',offer_draft_conflict:'This draft changed after you opened it. Your entries are still here; reopen the latest draft before saving.',draft_request_conflict:'This save request already created a different draft. Review your saved offers before trying again.'};
const failure=(message,code)=>Object.assign(new Error(message),{...(code?{code}:{}),customerSafe:true});
const plain=value=>!!value&&typeof value==='object'&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
function cleanValue(value,depth=0){
  if(depth>32)throw failure('The saved interview data could not be read.','invalid_draft');
  if(value===null||typeof value==='string'||typeof value==='boolean')return value;
  if(typeof value==='number'&&Number.isFinite(value))return value;
  if(Array.isArray(value))return value.map(v=>cleanValue(v,depth+1));
  if(!plain(value))throw failure('The saved interview data could not be read.','invalid_draft');
  return Object.fromEntries(Object.entries(value).filter(([key,v])=>!key.startsWith('_')&&(!PRIVATE.has(key)||(depth>0&&['status','user_id'].includes(key)))&&v!==undefined).map(([key,v])=>[key,cleanValue(v,depth+1)]));
}
export function cleanFullOfferData(value){
  if(!plain(value))throw failure(READ_ERROR);
  return cleanValue(cleanOfferDraftData(value));
}
function prepared(row){const data=row.offer_data||{};return !!(row.generated_at||row.signwell_document_id||data.generatedAt||data.generated_at||data.signwellDocumentId||data.signwell_document_id||data.signwell?.document_id||data.signwell?.response?.id||data.signwell?.response?.document_id||Object.hasOwn(data,'_hof_signature_delivery')||!['draft','generation failed'].includes(String(row.status||'Draft').toLowerCase()));}
const first=(data,keys,fallback='')=>{for(const key of keys)if(data[key]!==undefined&&data[key]!==null)return data[key];return fallback??'';};
export function projectFullOfferSource(payload,offerId,{mode='edit'}={}){
  const row=payload?.offer;
  if(!['edit','terms','inspect'].includes(mode)||!UUID.test(offerId||'')||payload?.offerId!==offerId||!plain(row)||row.id!==offerId||!plain(row.offer_data))throw failure(READ_ERROR);
  const isPrepared=prepared(row),intent=row.offer_data.userType??row.role,role=['agent','investor','homebuyer'].includes(intent)?intent:'agent';
  if(mode==='edit'&&isPrepared)throw failure(SAFE.offer_prepared,'offer_prepared');
  let data=cleanFullOfferData(row.offer_data);
  if(mode==='terms')data=Object.fromEntries(WEB_REUSABLE_TERM_KEYS.filter(key=>data[key]!==undefined&&data[key]!==null&&data[key]!=='').map(key=>[key,data[key]]));
  else{
    const raw=row.offer_data,names=Array.isArray(raw.uploadedDocNames)?raw.uploadedDocNames:Array.isArray(raw.uploadedDisclosureDocs)?raw.uploadedDisclosureDocs:Array.isArray(raw.uploadedDocs)?raw.uploadedDocs:[];
    if(names.length||Object.hasOwn(raw,'uploadedDocNames'))data.uploadedDocNames=[...new Set(names.map(doc=>typeof doc==='string'?doc:doc?.name).filter(name=>typeof name==='string'&&name.trim()).map(name=>name.trim()))];
    data.buyer1=first(data,['buyer1','buyerName'],row.buyer_name==='Unnamed buyer'?'':row.buyer_name);
    data.buyerEmail=first(data,['buyerEmail','buyer_email'],row.buyer_email);
    data.address=first(data,['address','propertyAddress','propAddress'],row.property_address==='Untitled offer'?'':row.property_address);
    data.price=first(data,['price','offerPrice'],row.offer_price);
  }
  data.userType=role;
  const version=row.last_updated??null;
  if(version!==null&&(typeof version!=='string'||!version||version.length>128))throw failure(READ_ERROR);
  return {id:mode==='terms'?null:offerId,sourceId:offerId,role,version:mode==='terms'?null:version,prepared:isPrepared,data,...(mode==='inspect'?{signatureRequestExists:!!row.signwell_document_id||Object.hasOwn(row.offer_data,'_hof_signature_delivery'),preparationInProgress:String(row.status||'').toLowerCase()==='generating'}: {})};
}
const text=(data,key)=>data[key]===undefined||data[key]===null||data[key]===''?null:String(data[key]);
function money(value,{positive=false}={}){const result=normalizeOfferMoney(value,{positive});if(!result.valid)throw failure(SAFE.invalid_draft,'invalid_draft');return result.value;}
export function buildFullOfferDraft(data){
  data=cleanFullOfferData(data);
  const role=['agent','investor'].includes(data.userType)?data.userType:'agent';
  const price=money(data.price??data.offerPrice,{positive:true});
  data.userType=role;
  const buyer=String(data.buyer1??data.buyerName??'').trim(),coBuyer=String(data.buyer2??data.buyer2Name??'').trim();
  if(buyer.length>180||coBuyer.length>180)throw failure('Keep each buyer name to 180 characters or fewer.','invalid_draft');
  if(!String(data.address||'').trim()&&!buyer&&!price)throw failure(SAFE.empty_draft,'empty_draft');
  data.price=price;data.buyer1=buyer;data.address=String(data.address??'').trim();data.buyerEmail=String(data.buyerEmail??'').trim();
  for(const key of ['offerPrice','offer_price'])if(Object.hasOwn(data,key))data[key]=price;
  if(coBuyer){data.buyer2=coBuyer;data.buyer2Name=coBuyer;}else for(const key of ['buyer2','buyer2Name','buyer2Email','buyer2_email'])delete data[key];
  const days=data.optionDays===undefined||data.optionDays===null||data.optionDays===''?null:Number(data.optionDays);
  if(days!==null&&(!Number.isSafeInteger(days)||days<0||days>365))throw failure(SAFE.invalid_draft,'invalid_draft');
  return {role,property_address:text(data,'address'),property_city:text(data,'city'),property_state:text(data,'state'),property_zip:text(data,'zip'),property_county:text(data,'county'),buyer_name:buyer||null,buyer_email:text(data,'buyerEmail'),buyer_phone:text(data,'buyerPhone'),buyer2_name:coBuyer||null,buyer2_email:coBuyer?text(data,'buyer2Email'):null,seller_name:text(data,'seller'),agent_name:text(data,'agentName'),agent_email:text(data,'agentEmail'),agent_phone:text(data,'agentPhone'),agent_license:text(data,'agentLicense'),agent_brokerage:text(data,'agentBrokerage'),agent_broker_license:text(data,'agentBrokerLicense'),offer_price:price,financing_type:text(data,'financing'),loan_amount:money(data.loanAmount),down_payment:money(data.downPayment),earnest_money:money(data.earnest),option_fee:money(data.optionFee),option_days:days,closing_date:text(data,'closingDate'),title_company:text(data,'titleCompany'),escrow_agent:text(data,'escrowAgent'),offer_data:data};
}
const stable=value=>JSON.stringify(value,(_key,v)=>plain(v)?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v);
async function run(client,userId,task,{fetchImpl=fetch,apiBaseUrl=HOME_OFFER_FLOW_ORIGIN,isCurrent=()=>true,timeoutMs=30_000}={},fallback=READ_ERROR){
  if(!client?.auth||!UUID.test(userId||''))throw sessionExpiredError();
  const base=new URL(apiBaseUrl);if(base.protocol!=='https:'||base.username||base.password)throw failure('Offers require a secure connection.');
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('A positive offer timeout is required.');
  const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer;
  const check=async()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw failure(fallback);const {data,error}=await client.auth.getSession();if(error||!data?.session?.access_token)throw sessionExpiredError();if(data.session.user?.id!==userId||!isCurrent())throw accountChangedError();return data.session.access_token;};
  const request=async(path,body)=>{
    const accessToken=await check(),url=new URL(path,base);
    const response=await fetchWithSessionRecovery({fetchImpl,url:url.toString(),request:{...(body?{method: 'POST'}:{method: 'GET'}),headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})},accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt});
    if(response.status===401)throw sessionExpiredError();
    if(response.status===404)throw failure('This offer is no longer available in your account. Refresh your offers.','offer_unavailable');
    const value=await response.json();await check();
    if(controller.signal.aborted||Date.now()>=deadlineAt)throw failure(fallback);
    if(!response.ok){const code=Object.hasOwn(SAFE,value?.code)?value.code:null;throw failure(code?SAFE[code]:fallback,code);}
    return value;
  };
  const work=task(request);
  try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure(fallback));},timeoutMs);})]);}
  catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code)||error?.customerSafe)throw error;throw failure(fallback);}
  finally{clearTimeout(timer);}
}
const sourcePath=id=>'/api/admin-dashboard?'+new URLSearchParams({scope:'agent_offer_source',offer_id:id});
export function loadFullOfferInterview(client,userId,offerId,options={}){
  if(!UUID.test(offerId||''))throw failure('Choose a saved offer.');
  return run(client,userId,async request=>projectFullOfferSource(await request(sourcePath(offerId)),offerId,{mode:options.mode||'edit'}),options);
}
export function saveFullOfferInterview(client,userId,{data,offerId=null,expectedLastUpdated,clientRequestId},options){
  if(offerId?(!UUID.test(offerId)||expectedLastUpdated===undefined||expectedLastUpdated!==null&&(typeof expectedLastUpdated!=='string'||!expectedLastUpdated||expectedLastUpdated.length>128)):!UUID.test(clientRequestId||''))throw failure('Reopen this draft before saving so its save request and current version can be verified.','invalid_draft');
  const draft=buildFullOfferDraft(data),body={offerId,draft,...(offerId?{expectedLastUpdated}:{clientRequestId})};
  let bytes=0;for(const character of JSON.stringify(body)){const p=character.codePointAt(0);bytes+=p<=127?1:p<=2047?2:p<=65535?3:4;}if(bytes>4*1024*1024)throw failure('This draft is too large to save. Keep document files in the document workflow.','invalid_draft');
  return run(client,userId,async request=>{
    const result=await request('/api/offer-draft',body),saved=result?.draft,target=offerId||clientRequestId;
    if(result?.ok!==true||saved?.id!==target||!UUID.test(saved.id)||typeof saved.last_updated!=='string'||!saved.last_updated||saved.last_updated.length>128)throw failure(UNCONFIRMED);
    if(!['draft','generation failed'].includes(String(saved.status||'Draft').toLowerCase()))throw failure(SAFE.offer_prepared,'offer_prepared');
    if(result.recovered===true){
      const recovered=projectFullOfferSource(await request(sourcePath(target)),target);
      const expected=stable(draft.offer_data),actual=stable(buildFullOfferDraft(recovered.data).offer_data);
      if(expected!==actual)throw failure(SAFE.draft_request_conflict,'draft_request_conflict');
      if(recovered.version!==saved.last_updated)throw failure(SAFE.offer_draft_conflict,'offer_draft_conflict');
    }
    return {id:saved.id,status:saved.status||'Draft',last_updated:saved.last_updated,recovered:result.recovered===true};
  },options,UNCONFIRMED);
}

export function fullOfferSaveFeedback(error){
  if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))return 'Sign in to the account that opened this offer before saving. Your entries are still here.';
  return SAFE[error?.code]||UNCONFIRMED;
}
