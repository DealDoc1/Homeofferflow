import {loadSupportCatalog,loadSupportReceipt,submitSupportRequest,supportRecordId} from '../api/native-support.mjs';
import {createStandaloneDeliveryRecovery} from '../data/standalone-delivery-recovery.mjs';
import {createSupportModel} from './support-model.mjs';
export function createNativeSupportRuntime({client,secureStore,uuid,apiOptions={},timeoutMs=30000}){
 if(!client?.auth||!secureStore?.getItemAsync||!secureStore?.setItemAsync||!secureStore?.deleteItemAsync||secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY===undefined||typeof uuid?.v4!=='function'||typeof uuid?.v5!=='function')throw TypeError('Owned native support adapters are required.');
 const options={keychainService:'homeofferflow.support-requests',keychainAccessible:secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
 const storage={getItem:key=>secureStore.getItemAsync(key,options),setItem:(key,value)=>secureStore.setItemAsync(key,value,options),removeItem:key=>secureStore.deleteItemAsync(key,options)};
 // Reuse the serialized, noncancellable pending-reference lane. The stored UUID
 // identifies a support request here; no message, email, token or client data.
 const pending=createStandaloneDeliveryRecovery({storage,formCodes:['support'],keyPrefix:'hof.support-delivery',errorPrefix:'support',timeoutMs}),sessions=new Map();
 return Object.freeze({createSession({userId,isCurrent}){
  if(typeof isCurrent!=='function')throw TypeError('A fixed support account lifetime is required.');supportRecordId(userId,'11111111-1111-4111-8111-111111111111',(name,namespace)=>uuid.v5(name,namespace));
  const token={};sessions.set(userId,token);const current=()=>sessions.get(userId)===token&&isCurrent();
  const context={userId,formCode:'support',isCurrent:current},guard=more=>({...apiOptions,...more,isCurrent:()=>current()&&(more?.isCurrent?.()??true)});
  return createSupportModel({userId,isCurrent:current,createRequestId:()=>uuid.v4(),expectedId:requestId=>supportRecordId(userId,requestId,(name,namespace)=>uuid.v5(name,namespace)),onDispose:()=>{if(sessions.get(userId)===token)sessions.delete(userId);},services:{
   catalog:()=>loadSupportCatalog(client,userId,guard()),receipt:requestId=>loadSupportReceipt(client,userId,requestId,{...guard(),uuidV5:(name,namespace)=>uuid.v5(name,namespace)}),
   readReference:()=>pending.read(context),submit:(requestId,payload)=>pending.submit({...context,agreementId:requestId},more=>submitSupportRequest(client,userId,{...payload,requestId},{...guard(more),uuidV5:(name,namespace)=>uuid.v5(name,namespace)})),release:requestId=>pending.release({...context,agreementId:requestId})
  }});
 }});
}
