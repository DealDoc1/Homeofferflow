import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
const lanes=new WeakMap(),UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const valid=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const failure=(message,code)=>Object.assign(new Error(message),{code});
export function createStandaloneCreateRecovery({storage,laneOwner=storage,createRequestId,identifier,fingerprintOf,formCodes,keyPrefix,errorPrefix,saveAgreement,loadAgreement,timeoutMs=30000}){
 if(!laneOwner||!['object','function'].includes(typeof laneOwner)||!storage?.getItem||!storage?.setItem||!storage?.removeItem||typeof createRequestId!=='function'||typeof identifier!=='function'||typeof fingerprintOf!=='function'||!Array.isArray(formCodes)||!formCodes.length||formCodes.some(code=>typeof code!=='string')||typeof keyPrefix!=='string'||!/^hof\.[a-z-]+-create$/.test(keyPrefix)||typeof errorPrefix!=='string'||!/^[a-z_]+$/.test(errorPrefix)||typeof saveAgreement!=='function'||typeof loadAgreement!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new TypeError('Complete standalone recovery adapters are required.');
 const codes=[...formCodes],uncertain=()=>failure('The agreement save could not be confirmed. Reopen the same agreement before starting another.',errorPrefix+'_unconfirmed'),storageError=()=>failure('The agreement request could not be stored securely. No new agreement was started.',errorPrefix+'_storage');
 if(!lanes.has(laneOwner))lanes.set(laneOwner,new Map());
 const pending=lanes.get(laneOwner),confirmed=new Set();
 const validate=(agreement,userId,formCode,requestId)=>{
  if(agreement?.id!==identifier(userId,requestId)||agreement.userId!==userId||agreement.formCode!==formCode||!/^[0-9a-f]{64}$/.test(fingerprintOf(agreement)||''))throw uncertain();
  return agreement;
 };
 function operate({userId,formCode,isCurrent=()=>true},task){
  if(!valid(userId)||!codes.includes(formCode))return Promise.reject(uncertain());
  const key=`${keyPrefix}.${userId}.${formCode}`;
  if(pending.has(key))return Promise.reject(failure('An agreement request is already in progress. Wait for its result.',errorPrefix+'_pending'));
  let active=true,timer;
  const check=()=>{if(!active)throw uncertain();if(!isCurrent())throw accountChangedError();};
  const read=async()=>{check();let value;try{value=await storage.getItem(key);}catch{throw storageError();}check();if(value===null||value===undefined)return null;if(!valid(value))throw storageError();return value;};
  const work=Promise.resolve().then(()=>task({key,check,read}));
  const result=Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{active=false;reject(uncertain());},timeoutMs);})]).finally(()=>{active=false;clearTimeout(timer);});
  pending.set(key,result);
  // Keep noncancellable storage work in its lane even after callers time out.
  work.finally(()=>{if(pending.get(key)===result)pending.delete(key);}).catch(()=>{});
  return result;
 }
 return Object.freeze({
  save(input){return operate(input,async({key,check,read})=>{
   if(confirmed.has(key))throw failure('This agreement was saved. Open it before starting another.',errorPrefix+'_already_saved');
   let requestId=await read();
   if(!requestId){requestId=createRequestId();if(!valid(requestId))throw storageError();try{await storage.setItem(key,requestId);}catch{throw storageError();}check();if(await read()!==requestId)throw storageError();}
   const agreement=await saveAgreement(input.userId,{formCode:input.formCode,sourceId:input.sourceId,requestId,answers:input.answers,...(input.sourceRevision!==undefined?{sourceRevision:input.sourceRevision}:{})},{isCurrent:()=>{check();return true;}});check();
   validate(agreement,input.userId,input.formCode,requestId);if(agreement.sourceId!==input.sourceId||input.sourceRevision!==undefined&&agreement.sourceRevision!==input.sourceRevision)throw uncertain();
   return {requestId,agreement};
  });},
  recover(input){return operate(input,async({check,read})=>{
   const requestId=await read();if(!requestId)return {kind:'none'};
   const agreementId=identifier(input.userId,requestId),agreement=await loadAgreement(input.userId,agreementId,{isCurrent:()=>{check();return true;}});check();
   if(agreement===null)return {kind:'not_found',requestId,agreementId};
   return {kind:'saved_agreement',requestId,agreement:validate(agreement,input.userId,input.formCode,requestId)};
  });},
  // Package PDFs can contain an existing form rather than the pending create.
  // Clear only the exact currently viewed source; an unrelated reference stays.
  acknowledgeVisible(input){
   const captured={userId:input?.userId,formCode:input?.formCode,isCurrent:input?.isCurrent,
    agreementId:input?.agreementId,expectedVersion:input?.expectedVersion};
   return operate(captured,async({key,check,read})=>{
    if(!valid(captured.agreementId)||typeof captured.expectedVersion!=='string'||!captured.expectedVersion)throw uncertain();
    const requestId=await read();if(!requestId||identifier(captured.userId,requestId)!==captured.agreementId)return {acknowledged:false};
    const agreement=await loadAgreement(captured.userId,captured.agreementId,{isCurrent:()=>{check();return true;}});check();
    validate(agreement,captured.userId,captured.formCode,requestId);
    if(agreement.version!==captured.expectedVersion)throw uncertain();
    // Hold the lane and prevent a second create even if noncancellable removal
    // finishes after the caller timed out. Never clear a delivery reference.
    if(await read()!==requestId)throw uncertain();
    confirmed.add(key);
    try{await storage.removeItem(key);}catch{throw storageError();}check();
    if(await read()!==null)throw storageError();return {acknowledged:true,id:agreement.id};
   });
  },
  // A caller acknowledges only after visibly opening the owned saved agreement.
  acknowledge(input){return operate(input,async({key,check,read})=>{
   if(!valid(input.requestId)||await read()!==input.requestId)throw uncertain();
   const agreement=await loadAgreement(input.userId,identifier(input.userId,input.requestId),{isCurrent:()=>{check();return true;}});check();validate(agreement,input.userId,input.formCode,input.requestId);
   if(input.expectedVersion!==undefined&&(typeof input.expectedVersion!=='string'||agreement.version!==input.expectedVersion))throw uncertain();
   try{await storage.removeItem(key);}catch{throw storageError();}check();if(await read()!==null)throw storageError();confirmed.add(key);return {id:agreement.id};
  });}
 });
}
