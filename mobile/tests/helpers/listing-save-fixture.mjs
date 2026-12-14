import {createHash} from 'node:crypto';
import {createNativeListingRuntime} from '../../src/listing/native-listing-runtime.mjs';
import {listingDraftId} from '../../src/api/listing-drafts.mjs';
import {owner,sourceId,requestId,uuidV5} from './representation-fixtures.mjs';
export {owner,sourceId,requestId,uuidV5};
export const listingValues={
 'TXR-1101':{seller_one:'José QA 李',property_address:'1 Fictional Road',term_start:'2026-12-08',term_end:'2027-03-08',listing_price:'350,000',fee_basis:'percentage',fee_amount:'2.5',additional_fee_basis:'none',mls_filing:'standard',internet_display:'full',hoa:'no',keybox:'yes',disclose_buyer_expenses:'yes',intermediary:'not_authorized',foreign_person:'unanswered',signer_plan:'clients_and_associate',financing:[],addenda:[]},
 'TXR-1102':{landlord_one:'QA Landlord',property_address:'2 Fictional Road',term_start:'2026-12-08',term_end:'2027-03-08',listing_price:'2,500',lease_min_months:'12',lease_max_months:'24',fee_scope:'with_other_broker',fee_basis:'month_percentage',fee_amount:'100',cobroker_basis:'month_percentage',cobroker_amount:'50',renewal_basis:'other',renewal_other:'No renewal compensation',sale_fee_basis:'percentage',sale_fee_amount:'0',mls_filing:'standard',internet_display:'full',make_ready:'not_authorized',hoa:'no',keybox:'yes',intermediary:'not_authorized',signer_plan:'clients_and_associate',addenda:[]}
};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
export function listingSaveFixture(options={}){
 const rows=new Map(),values=new Map(),requests=[],storageCalls=[],sources=['TXR-1101','TXR-1102'].map(form_code=>({id:sourceId,form_code,source_revision:'source-v1',status:'approved',authorization_attested:true,storage_path:'PRIVATE',brokerage_id:'PRIVATE'}));let ids=0,authOwner=owner;
 const flags={version:1,editVersion:1,lost:false,missingProtocol:false,postError:null,postGate:null,...options.flags};
 const secureStore={WHEN_UNLOCKED_THIS_DEVICE_ONLY:'device-only',getItemAsync:async(key,opts)=>{storageCalls.push({method:'get',key,options:opts});return values.get(key)??null;},setItemAsync:async(key,value,opts)=>{storageCalls.push({method:'set',key,value,options:opts});values.set(key,value);},deleteItemAsync:async(key,opts)=>{storageCalls.push({method:'remove',key,options:opts});values.delete(key);}};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:authOwner},access_token:'fixture-token'}}})}};
 const fetchImpl=async(url,init)=>{
  const target=new URL(url);if(target.origin!=='https://www.homeofferflow.com')throw Error('No external origin permitted');
  const body=init.body?JSON.parse(init.body):null;requests.push({url,init,body});
  if(target.searchParams.get('scope')==='approved_brokerage_sources')return json({nativeListingDraftVersion:flags.version,nativeListingEditVersion:flags.editVersion,sources});
  if(target.searchParams.get('scope')==='native_listing_draft'){const row=rows.get(target.searchParams.get('agreement_id'));return json({...(flags.missingProtocol?{}:{nativeListingDraftVersion:1}),agreement:row||null},row?200:404);}
  if(target.searchParams.has('preview_agreement')||target.pathname==='/api/signwell-status'&&body?.action==='download_completed_pdf'){
   const id=target.searchParams.get('preview_agreement')||body.agreementId,row=rows.get(id);
   if(!row)return json({error:'Not found'},404);
   if(flags.pdfGate)await flags.pdfGate;
   return new Response(flags.pdfBytes||new TextEncoder().encode('%PDF-1.7 fictional original listing bytes'),{headers:{'Content-Type':flags.pdfContentType||'application/pdf'}});
  }
  if(init.method==='POST'&&['update_txr_1101_draft','update_txr_1102_draft'].includes(body.action)){
   const row=rows.get(body.agreementId);
   if(!row?.canEdit||row.userId!==authOwner||row.version!==body.updatedAt)return json({error:'Changed'},409);
   Object.assign(row,{clientNames:structuredClone(body.clientNames),answers:structuredClone(body.agreementData),version:new Date(Date.parse(row.version)+1000).toISOString(),status:'draft'});
   if(flags.lostUpdate){flags.lostUpdate=false;throw Error('Fictional lost update response');}
   return json({status:'ok',agreement:{id:row.id,agent_user_id:row.userId,form_code:row.formCode,form_source_id:row.sourceId,source_revision:row.sourceRevision,client_names:row.clientNames,agreement_data:{...row.answers,_hof_creation_fingerprint_v1:row.creationFingerprint},updated_at:row.version,status:row.status,signwell_document_id:row.documentId,signwell_status:row.signingStatus}});
  }
  if(init.method!=='POST'||body.action!=='create_native_listing_draft')throw Error('Unexpected fictional API action');
  if(flags.postError)return json({nativeListingDraftVersion:1,error:flags.postError},400);
  const id=listingDraftId(authOwner,body.requestId,uuidV5),fingerprint=createHash('sha256').update(JSON.stringify(body)).digest('hex');
  if(rows.has(id)&&rows.get(id).creationFingerprint!==fingerprint)return json({nativeListingDraftVersion:1,error:'Existing identity',refreshRequired:true},409);
  if(!rows.has(id))rows.set(id,{id,userId:authOwner,formCode:body.formCode,sourceId:body.formSourceId,sourceRevision:body.expectedSourceRevision,clientNames:body.clientNames,answers:body.agreementData,status:'draft',canEdit:true,signingStatus:null,documentId:null,version:'2026-12-08T12:00:00Z',creationFingerprint:fingerprint});
  if(flags.postGate)await flags.postGate;
  if(flags.lost){flags.lost=false;throw Error('Fictional lost save response');}
  return json({nativeListingDraftVersion:1,agreement:rows.get(id)},201);
 };
 const apiOptions={fetchImpl,...options.apiOptions},sdk={v4:()=>{ids++;return ids===1?requestId:`55555555-5555-4555-8555-${String(ids).padStart(12,'0')}`;},v5:uuidV5};
 const runtime=createNativeListingRuntime({client,secureStore,uuid:sdk,addressRuntime:{createAddressLookup:input=>({...input,available:async()=>false})},apiOptions,recoveryTimeoutMs:options.recoveryTimeoutMs||30000});
 return {rows,values,requests,storageCalls,sources,flags,secureStore,client,apiOptions,runtime,sdk,ids:()=>ids,setOwner:value=>{authOwner=value;},session:changes=>runtime.createSession({userId:owner,isCurrent:()=>true,...changes}),async interview(session,code='TXR-1101'){await session.loadSources();await session.recover(code);const model=session.createInterview(code);for(const [key,value]of Object.entries(listingValues[code]))model.set(key,value);return model;}};
}
