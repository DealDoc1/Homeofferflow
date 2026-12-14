import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createNativeAmendmentRuntime} from '../../src/amendment/native-amendment-runtime.mjs';
import {standaloneDraftId} from '../../src/data/standalone-draft-id.mjs';
import {owner,sourceId,requestId,uuidV5} from './representation-fixtures.mjs';
export {owner,sourceId,requestId};
const root=fileURLToPath(new URL('../../../',import.meta.url)),bridge=fileURLToPath(new URL('./amendment-parser-bridge.py',import.meta.url));
export function amendmentSessionFixture(){
 const values=new Map(),rows=new Map(),calls=[],storageCalls=[],flags={capability:1,current:true,lostCreate:false,lostEdit:false,failRead:false,storeGate:null,revision:'qa-amendment'};
 let ids=0,authOwner=owner,stamp=0;
 const key=(k,o)=>o.keychainService+'|'+k;
 const secureStore={WHEN_UNLOCKED_THIS_DEVICE_ONLY:'device-only',getItemAsync:async(k,o)=>{storageCalls.push({kind:'get',key:k,options:o});return values.get(key(k,o))??null;},setItemAsync:async(k,v,o)=>{storageCalls.push({kind:'set',key:k,value:v,options:o});if(flags.storeGate)await flags.storeGate;values.set(key(k,o),v);},deleteItemAsync:async(k,o)=>{storageCalls.push({kind:'remove',key:k,options:o});values.delete(key(k,o));}};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:authOwner},access_token:'fictional'}}})}};
 const uuid={v4:()=>{ids++;return ids===1?requestId:`33333333-3333-4333-8333-${String(ids).padStart(12,'0')}`;},v5:uuidV5};
 const version=()=>`2026-12-10T12:00:${String(++stamp).padStart(2,'0')}Z`;
 const parse=body=>JSON.parse(execFileSync(process.env.HOF_PYTHON||'python3',[bridge],{cwd:root,input:JSON.stringify({formCode:'TREC-39-11',formSourceId:sourceId,...body.answers}),encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));
 const apiOptions={fetchImpl:async(url,init)=>{
  if(new URL(url).origin!=='https://www.homeofferflow.com')throw Error('Unexpected origin');
  const body=init.body?JSON.parse(init.body):null;calls.push(body||{scope:new URL(url).search});
  if(!body&&new URL(url).searchParams.has('preview_agreement'))return new Response('%PDF-fictional-amendment-original',{headers:{'Content-Type':'application/pdf'}});
  if(!body)return Response.json({nativeStandaloneDraftVersion:1,nativeAmendmentDraftVersion:flags.capability,sources:[{id:sourceId,form_code:'TREC-39-11',source_revision:flags.revision,status:'approved',authorization_attested:true},{id:'44444444-4444-4444-8444-444444444444',form_code:'TXR-1506',source_revision:'qa-notice',status:'approved',authorization_attested:true}]});
  if(body.action==='create_native_standalone_draft'){
   const id=standaloneDraftId(authOwner,body.requestId,uuidV5),parsed=parse(body),fingerprint=createHash('sha256').update(JSON.stringify(parsed)).digest('hex');
   if(rows.has(id)&&rows.get(id).creationFingerprint!==fingerprint)return Response.json({error:'PRIVATE'},{status:409});
   if(!rows.has(id))rows.set(id,{id,userId:authOwner,formCode:'TREC-39-11',sourceId,sourceRevision:body.expectedSourceRevision,...parsed,status:'draft',signingStatus:null,documentId:null,version:version(),creationFingerprint:fingerprint,deliveryReserved:false,canEdit:true});
   if(flags.lostCreate){flags.lostCreate=false;throw Error('PRIVATE lost reply');}
   return Response.json({nativeStandaloneDraftVersion:1,agreement:rows.get(id)});
  }
  const row=rows.get(body.agreementId);
  if(body.action==='get_native_standalone_draft')return flags.failRead?Response.json({error:'PRIVATE'},{status:503}):Response.json({nativeStandaloneDraftVersion:1,agreement:row?.userId===authOwner?row:null});
  if(body.action==='update_native_standalone_draft'){
   if(!row||row.userId!==authOwner||row.documentId||row.deliveryReserved)return Response.json({error:'PRIVATE'},{status:403});
   if(row.version!==body.expectedVersion)return Response.json({error:'PRIVATE'},{status:409});
   Object.assign(row,parse(body),{version:version()});
   if(flags.lostEdit){flags.lostEdit=false;throw Error('PRIVATE lost edit');}
   return Response.json({nativeStandaloneDraftVersion:1,agreement:row});
  }
  throw Error('Unexpected action');
 }};
 const addressCalls=[],addressRuntime={createAddressLookup:context=>{addressCalls.push(context);return {...context,available:async()=>false};}};
 const config={client,secureStore,uuid,addressRuntime,apiOptions};
 const createRuntime=extra=>createNativeAmendmentRuntime({...config,...extra});
 const runtime=createRuntime();
 const session=()=>runtime.createSession({userId:owner,isCurrent:()=>flags.current});
 const interview=async(s=session())=>{await s.loadSources();await s.recover('TREC-39-11');const model=s.createInterview('TREC-39-11');for(const[k,v]of Object.entries({propertyAddress:'2 Fictional QA Road',buyerOne:'Buyer QA José 李',sellerOne:'Seller QA','amendmentChange:repairs':true,repairsText:'Agreed repairs — café 李.',amendmentReviewAcknowledgment:true}))model.set(k,v);return {s,model};};
 return {values,rows,calls,storageCalls,flags,config,createRuntime,session,interview,addressCalls,ids:()=>ids,setOwner:id=>{authOwner=id;}};
}
