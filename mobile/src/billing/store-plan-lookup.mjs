// Shared lifetime for noncancellable native store metadata operations.
import {claimStoreConnection} from './store-connection-lane.mjs';
export function createReadOnlyStorePlanLookup({sdk,validate,load,failure,timeoutMs=30000}){
 if(typeof validate!=='function'||typeof load!=='function'||typeof failure!=='function'||!sdk||!['initConnection','fetchProducts','endConnection'].every(key=>typeof sdk[key]==='function')
  ||!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>30000)throw TypeError('Store metadata adapters are required.');
 return async({products,isCurrent=()=>true})=>{
  const configured=validate(products);
  const lane=claimStoreConnection(sdk,failure);let expired=false,timer;
  const check=()=>{if(expired||!isCurrent())throw failure();};
  const work=(async()=>{
   let started=false,projected;
   try{
    check();started=true;if(await sdk.initConnection()!==true)throw failure();check();
    projected=await load({sdk,products:configured,check});check();
   }finally{
    // Native I/O cannot be cancelled. Keep the lane until it really settles.
    if(!started)lane.release();
    else {
     try{if(await sdk.endConnection()!==true)throw failure();lane.release();}
     catch{lane.poison();throw failure('restart');}
    }
   }
   check();return projected;
  })();
  try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(failure());},timeoutMs);})]);}
  catch(error){if(error?.code===failure('busy').code||error?.code===failure('restart').code)throw error;throw failure();}
  finally{clearTimeout(timer);}
 };
}

