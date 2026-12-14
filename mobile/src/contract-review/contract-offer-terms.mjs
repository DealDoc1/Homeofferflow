import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
import {CONTRACT_TERM_FIELDS} from './generated-contract-term-schema.mjs';
export {CONTRACT_TERM_FIELDS};
const invalid=()=>Object.assign(Error('The extracted PDF terms could not be verified. Review the original.'),{code:'contract_terms_invalid'});
export function projectContractTerms(value,pageCount){
 if(value?.version!==1||!/^[a-f0-9]{64}$/.test(value.pdfSha256)||typeof value.confirmationReceipt!=='string'||!value.confirmationReceipt||value.confirmationReceipt.length>2048||!Array.isArray(value.candidates)||value.candidates.length!==CONTRACT_TERM_FIELDS.length)throw invalid();
 const rows=new Map();
 for(const row of value.candidates){
  const spec=CONTRACT_TERM_FIELDS.find(f=>f[0]===row?.key);
  if(!spec||rows.has(row.key)||!['observed','needs_review','not_visible'].includes(row.status)||typeof row.value!=='string'||row.value.length>64
   ||!(row.page===null||Number.isInteger(row.page)&&row.page>=1&&row.page<=pageCount)||row.status==='observed'&&(!row.value||row.page===null)||row.status!=='observed'&&row.value!=='')throw invalid();
  if(row.value&&(spec[2]==='choice'&&!spec[3].some(c=>c[0]===row.value)||spec[2]==='amount'&&!/^\d{1,9}(?:\.\d{1,2})?$/.test(row.value)||spec[2]==='integer'&&(!/^\d{1,3}$/.test(row.value)||Number(row.value)>365)||spec[2]==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(row.value)))throw invalid();
  rows.set(row.key,{key:row.key,value:row.value,status:row.status,page:row.page});
 }
 return{version:1,pdfSha256:value.pdfSha256,confirmationReceipt:value.confirmationReceipt,candidates:CONTRACT_TERM_FIELDS.map(([key])=>rows.get(key))};
}
export function confirmedContractRequest(proof,terms,asOf,confirmed){
 if(proof?.version!==1||typeof proof.confirmationReceipt!=='string'||confirmed!==true||!terms||Object.keys(terms).length!==CONTRACT_TERM_FIELDS.length
   ||!CONTRACT_TERM_FIELDS.every(([key,,type,choices])=>typeof terms[key]==='string'&&terms[key].trim().length>0&&terms[key].length<=64&&(type!=='choice'||choices.some(c=>c[0]===terms[key])))||!/^\d{4}-\d{2}-\d{2}$/.test(asOf))throw Object.assign(Error('Verify and fill every term and the evaluation date before scoring.'),{code:'contract_terms_incomplete'});
 return{action:'score_uploaded_terms',contractTermReviewVersion:1,confirmed:true,confirmationReceipt:proof.confirmationReceipt,terms:Object.fromEntries(CONTRACT_TERM_FIELDS.map(([key])=>[key,terms[key].trim()])),asOf};
}
export function projectContractStrength(value,proof,asOf){
 if(value?.contractTermReviewVersion!==1||value.pdfSha256!==proof?.pdfSha256)throw invalid();
 if(value.ready===false&&value.score===null)return{ready:false,score:null};
 if(value.ready!==true||!Number.isInteger(value.score)||value.score<0||value.score>100||value.basis!=='confirmed_uploaded_terms'||value.marketMode!=='terms_only'||value.asOf!==asOf
  ||!['strengths','risks','suggestions'].every(key=>Array.isArray(value[key])&&value[key].length<=20&&value[key].every(s=>typeof s==='string'&&s.length<=1000)))throw invalid();
 return{ready:true,score:value.score,asOf:value.asOf,basis:value.basis,marketMode:value.marketMode,pdfSha256:value.pdfSha256,...Object.fromEntries(['strengths','risks','suggestions'].map(key=>[key,[...value[key]]]))};
}
export function createContractTermScoreApi({client,fetchImpl=fetch,timeoutMs=30000}){
 if(!client?.auth?.getSession||typeof fetchImpl!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('Contract scoring adapters are required.');
 const failure=(message,code='contract_strength_unconfirmed')=>Object.assign(Error(message),{code});
 return async({userId,isCurrent,proof,terms,asOf,confirmed,signal})=>{
  const body=confirmedContractRequest(proof,terms,asOf,confirmed),controller=new AbortController();let timer;
  const check=()=>{if(!isCurrent?.())throw failure('Your account changed. Reopen contract review.','account_changed');if(controller.signal.aborted)throw failure('Strength could not be confirmed. No automatic retry was sent.');};
  const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
  const session=async()=>{check();const result=await client.auth.getSession();check();if(result?.error||!result?.data?.session?.access_token||result.data.session.user?.id!==userId)throw failure('Sign in to the same account before scoring.','session_expired');return result.data.session;};
  const work=(async()=>{
   const auth=await session();
   const response=await fetchImpl(`${HOME_OFFER_FLOW_ORIGIN}/api/ai-offer-review?mode=contract-review`,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,headers:{Authorization:`Bearer ${auth.access_token}`,'Content-Type':'application/json','X-HOF-Contract-Consent':'true','X-HOF-Contract-Term-Review':'1'},body:JSON.stringify(body)});
   check();await session();if(Number(response.headers?.get?.('Content-Length')||0)>32768)throw invalid();
   const value=await response.json();check();await session();
   if(!response.ok)throw failure(response.status===400&&typeof value.error==='string'&&value.error.length<=300?value.error:'Strength could not be confirmed. No automatic retry was sent.');
   return projectContractStrength(value,proof,asOf);
  })();
  try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure('Strength could not be confirmed. No automatic retry was sent.'));},timeoutMs);})]);}
  catch(error){if(['contract_strength_unconfirmed','contract_terms_invalid','contract_terms_incomplete','account_changed','session_expired'].includes(error?.code))throw error;throw failure('Strength could not be confirmed. No automatic retry was sent.');}
  finally{clearTimeout(timer);controller.abort();signal?.removeEventListener('abort',abort);}
 };
}
