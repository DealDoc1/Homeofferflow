import {createNativeSupportRuntime}from'../../src/support/native-support-runtime.mjs';
import {WEB_SUPPORT_FIELDS as fields}from'../../src/support/web-support-fields.generated.mjs';
import {supportRecordId}from'../../src/api/native-support.mjs';
import {owner,requestId,uuidV5}from'./representation-fixtures.mjs';
export {owner,requestId,uuidV5};
export const supportKey=`hof.support-delivery.${owner}.support`;
export function supportFixture({timeoutMs=30000}={}){
 const values=new Map(),records=new Map(),requests=[],storageCalls=[],flags={version:1,lost:false,noInsert:false,deleteFail:false,writeFail:false,storageGate:null,sendGate:null};let authOwner=owner,current=true,ids=0;
 const secureStore={WHEN_UNLOCKED_THIS_DEVICE_ONLY:'device-only',getItemAsync:async(key,options)=>{storageCalls.push({method:'get',key,options});return values.get(key)??null;},setItemAsync:async(key,value,options)=>{storageCalls.push({method:'set',key,value,options});if(flags.storageGate)await flags.storageGate;if(flags.writeFail)throw Error('PRIVATE');values.set(key,value);},deleteItemAsync:async(key,options)=>{storageCalls.push({method:'delete',key,options});if(flags.deleteFail)throw Error('PRIVATE');values.delete(key);}};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:authOwner},access_token:'fictional-token'}}})}},uuid={v4:()=>{ids++;return ids===1?requestId:`55555555-5555-4555-8555-${String(ids).padStart(12,'0')}`;},v5:uuidV5};
 const apiOptions={fetchImpl:async(url,init)=>{
  if(url!=='https://www.homeofferflow.com/api/submit-feedback')throw Error('Unexpected origin');const body=JSON.parse(init.body);requests.push({body,url,init});
  if(body.action==='native_feedback_catalog'){if(flags.catalogGate)await flags.catalogGate;return Response.json({nativeFeedbackVersion:flags.version,issueTypes:fields.topics.map(o=>({id:o.value,label:o.label})),maxMessageLength:4000,maxBodyBytes:12000,calibrationScenarios:fields.scenarios.map(o=>o.value)});}
  if(body.action==='native_feedback_status')return Response.json({nativeFeedbackVersion:1,requestId:body.requestId,receipt:records.get(body.requestId)||null});
  if(body.action!=='submit_native_feedback')throw Error('Unexpected action');
  if(values.get(supportKey)!==body.requestId)throw Error('Request reference was not persisted before submission');
  if(flags.sendGate)await flags.sendGate;
  if(!flags.noInsert)records.set(body.requestId,{id:supportRecordId(owner,body.requestId,uuidV5),userId:owner,issueType:body.issueType,createdAt:'2026-12-09T12:00:00Z'});
  if(flags.lost)throw Error('PRIVATE lost response');return Response.json({nativeFeedbackVersion:1,requestId:body.requestId,receipt:records.get(body.requestId)||null},{status:flags.noInsert?503:201});
 }};
 const runtime=createNativeSupportRuntime({client,secureStore,uuid,apiOptions,timeoutMs});
 return{values,records,requests,storageCalls,flags,client,secureStore,uuid,apiOptions,runtime,ids:()=>ids,setOwner:v=>authOwner=v,setCurrent:v=>current=v,session:()=>runtime.createSession({userId:owner,isCurrent:()=>current})};
}
