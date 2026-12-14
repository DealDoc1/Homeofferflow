import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {accountChangedError,sessionExpiredError,fetchWithSessionRecovery} from '../auth/session-recovery-fetch.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)&&!/^0{8}-0{4}-0{4}-0{12}$/.test(v);
const fail=(code='timeline_unconfirmed')=>Object.assign(Error(code==='timeline_conflict'?'The saved dates changed. Check the latest timeline before saving again.':'The contract timeline could not be confirmed. Check saved dates before trying again.'),{code});
export function timelineDate(value,required=false){
 if(value===''&&!required)return '';
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))throw fail('timeline_invalid');
 const date=new Date(value+'T00:00:00Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==value)throw fail('timeline_invalid');return value;
}
export function timelineEntries(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||!Array.isArray(input.milestones)||input.milestones.length>12)throw fail('timeline_invalid');
 const seen=new Set(),milestones=[];
 for(const row of input.milestones){
  if(!row||typeof row.label!=='string'||typeof row.date!=='string')throw fail('timeline_invalid');
  const label=row.label.trim();if(!label&&!row.date)continue;
  if(label.length<2||label.length>80)throw fail('timeline_invalid');
  const date=timelineDate(row.date,true),key=label.replace(/\s+/gu,' ').toLowerCase()+'|'+date;
  if(seen.has(key))throw fail('timeline_invalid');seen.add(key);milestones.push({label,date});
 }
 return{effectiveDate:timelineDate(input.effectiveDate,true),closingDate:timelineDate(input.closingDate),milestones};
}
export function projectTimelineTracking(value){
 if(!value||![1,2].includes(value.version)||value.acceptedContractConfirmed!==true||typeof value.updatedAt!=='string'||value.updatedAt.length>64||!/(?:Z|[+-]\d{2}:\d{2})$/.test(value.updatedAt)||!Number.isFinite(Date.parse(value.updatedAt)))throw fail();
 return{version:value.version,acceptedContractConfirmed:true,...timelineEntries(value),optionDeadline:timelineDate(value.optionDeadline),updatedAt:value.updatedAt};
}
export function projectContractTimeline(value,offerId){
 if(!uuid(offerId)||value?.nativeContractTimelineVersion!==1||value.offerId!==offerId||typeof value.canEdit!=='boolean'||!['inactive_offer','unsupported_tracking',null].includes(value.reason)||typeof value.address!=='string'||value.address.length>500||value.canEdit&&value.reason!==null)throw fail();
 return{offerId,address:value.address,canEdit:value.canEdit,reason:value.reason,tracking:value.tracking===null?null:projectTimelineTracking(value.tracking)};
}
async function request(client,userId,offerId,body,{fetchImpl=fetch,isCurrent=()=>true,timeoutMs=30000}={}){
 if(!uuid(userId)||!uuid(offerId)||!client?.auth?.getSession||typeof isCurrent!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw fail();
 const controller=new AbortController(),deadlineAt=Date.now()+timeoutMs;let timer;
 const check=()=>{if(!isCurrent())throw accountChangedError();if(controller.signal.aborted||Date.now()>=deadlineAt)throw fail();};
 const auth=async()=>{check();const result=await client.auth.getSession();check();if(result?.error||!result?.data?.session?.access_token)throw sessionExpiredError();if(result.data.session.user?.id!==userId)throw accountChangedError();return result.data.session.access_token;};
 const work=(async()=>{
  const accessToken=await auth();check();const url=HOME_OFFER_FLOW_ORIGIN+'/api/admin-dashboard'+(body?'':'?'+new URLSearchParams({scope:'native_contract_timeline',offer_id:offerId}));
  const init={method:body?'POST':'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})};
  const response=body?await fetchImpl(url,{...init,headers:{...init.headers,Authorization:'Bearer '+accessToken},signal:controller.signal}):await fetchWithSessionRecovery({fetchImpl,url,request:init,accessToken,auth:client.auth,expectedUserId:userId,signal:controller.signal,deadlineAt});
  check();await auth();if(response.status===401)throw sessionExpiredError();if(response.status===409)throw fail('timeline_conflict');if(!response.ok||Number(response.headers?.get?.('content-length')||0)>64000)throw fail();
  const value=await response.json();check();await auth();return value;
 })();
 try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(fail());},timeoutMs);})]);}
 catch(error){if(['account_changed','session_expired','session_refresh_timeout','timeline_conflict'].includes(error?.code))throw error;throw fail();}
 finally{clearTimeout(timer);controller.abort();}
}
export async function loadContractTimeline(client,userId,offerId,options){return projectContractTimeline(await request(client,userId,offerId,null,options),offerId);}
export async function saveContractTimeline(client,userId,baseline,input,{confirmed=false,...options}={}){
 if(confirmed!==true||baseline?.canEdit!==true||!uuid(baseline.offerId))throw fail('timeline_invalid');
 const entries=timelineEntries(input),expectedUpdatedAt=baseline.tracking?.updatedAt??null;
 const result=await request(client,userId,baseline.offerId,{action:'save_agent_contract_timeline',offerId:baseline.offerId,...entries,expectedUpdatedAt},options);
 if(result?.ok!==true||result.offerId!==baseline.offerId)throw fail();const receipt=projectTimelineTracking(result.tracking);
 if(JSON.stringify(timelineEntries(receipt))!==JSON.stringify(entries))throw fail();
 const saved=await loadContractTimeline(client,userId,baseline.offerId,options);
 if(JSON.stringify(saved.tracking)!==JSON.stringify(receipt))throw fail();return saved;
}
