import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,lanes=new WeakMap();
const valid=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';

// Persist only the owned agreement UUID. No names, emails, terms, tokens or PDF.
export function createStandaloneDeliveryRecovery({storage,formCodes,keyPrefix,errorPrefix,timeoutMs=150000}){
 if(!Array.isArray(formCodes)||!formCodes.length||formCodes.some(code=>typeof code!=='string')||typeof keyPrefix!=='string'||!/^hof\.[a-z-]+-delivery$/.test(keyPrefix)||typeof errorPrefix!=='string'||!/^[a-z_]+$/.test(errorPrefix)||!storage?.getItem||!storage?.setItem||!storage?.removeItem||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('Secure signing recovery storage is required.');
 const codes=[...formCodes],failure=()=>Object.assign(new Error('This device could not confirm its saved signing reference. Check the existing packet before sending again.'),{code:errorPrefix+'_delivery_storage'});
 if(!lanes.has(storage))lanes.set(storage,new Map());const pending=lanes.get(storage);
 const operate=(input,task)=>{
  if(!valid(input?.userId)||!codes.includes(input.formCode)||typeof input.isCurrent!=='function')return Promise.reject(failure());
  const key=`${keyPrefix}.${input.userId}.${input.formCode}`;
  if(pending.has(key))return Promise.reject(Object.assign(failure(),{code:errorPrefix+'_delivery_pending'}));
  let active=true,timer;const check=()=>{if(!active)throw failure();if(!input.isCurrent())throw accountChangedError();};
  const read=async()=>{check();let value;try{value=await storage.getItem(key);}catch{throw failure();}check();if(value==null)return null;if(!valid(value))throw failure();return value;};
  const work=Promise.resolve().then(()=>task({key,check,read}));
  const result=Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{active=false;reject(failure());},timeoutMs);})]).finally(()=>{active=false;clearTimeout(timer);});
  pending.set(key,result);work.finally(()=>{if(pending.get(key)===result)pending.delete(key);}).catch(()=>{});return result;
 };
 return Object.freeze({
  read(input){return operate(input,({read})=>read());},
  submit(input,send){return operate(input,async({key,check,read})=>{
   if(!valid(input.agreementId)||typeof send!=='function')throw failure();
   const existing=await read();if(existing&&existing!==input.agreementId)throw failure();
   if(!existing){try{await storage.setItem(key,input.agreementId);}catch{throw failure();}check();}
   if(await read()!==input.agreementId)throw failure();check();
   const result=await send({isCurrent:()=>{check();return true;}});check();return result;
  });},
  release(input){return operate(input,async({key,check,read})=>{
   if(!valid(input.agreementId)||await read()!==input.agreementId)throw failure();
   try{await storage.removeItem(key);}catch{throw failure();}check();if(await read()!==null)throw failure();return true;
  });}
 });
}
