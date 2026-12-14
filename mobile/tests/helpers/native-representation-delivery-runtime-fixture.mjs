import {createNativeRepresentationRuntime} from '../../src/representation/native-representation-runtime.mjs';
import {owner,source,sourceId,requestId,row,uuidV5,interviewValues} from './representation-fixtures.mjs';
import {representationDraftId} from '../../src/api/representation-drafts.mjs';
const json=body=>new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
export function nativeDeliveryRuntimeFixture(){
 const values=new Map(),events=[],records=new Map(),id=representationDraftId(owner,requestId,uuidV5);let lose=false,state='sent';
 const secureStore={WHEN_UNLOCKED_THIS_DEVICE_ONLY:'device-only',getItemAsync:async(key,options)=>{events.push({storage:'get',key,options});return values.get(key)??null;},setItemAsync:async(key,value,options)=>{events.push({storage:'set',key,value,options});values.set(key,value);},deleteItemAsync:async(key,options)=>{events.push({storage:'remove',key,options});values.delete(key);}};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fixture'}}})}};
 const proof=(r,emails=null)=>({reviewProtocolVersion:1,agreementId:r.id,agreementVersion:r.updated_at,formCode:r.form_code,applySigningOrder:false,packetFingerprint:'c'.repeat(64),...(emails?{readyForDelivery:true}:{}),recipients:[{id:'1',name:r.client_names[0],email:emails?.[0]||'',emailEditable:true,label:'Client 1'},{id:'associate',name:'QA Agent',email:'agent@example.test',emailEditable:false,label:'Associate signer (your account)'}],packet:{pageCount:2,included:[r.form_code],informationOnly:[],pending:[],otherDocuments:[]}});
 const apiOptions={fetchImpl:async(url,init)=>{
  const u=new URL(url),body=init.body?JSON.parse(init.body):null;events.push({url,method:init.method,body});
  const r=records.get(id);
  if(init.method==='GET'){
   if(u.searchParams.get('scope')==='approved_brokerage_sources')return json({representationDraftRequestVersion:1,sources:[source()]});
   if(u.searchParams.get('scope')==='representation_agreement_source')return json({agreement:r||null});
   if(u.searchParams.get('scope')==='standalone_signing_recipients'){if(r.signwell_document_id)throw Error('Tracked request');return json(proof(r));}
   if(u.searchParams.has('preview_agreement'))return new Response('%PDF-1.7 original saved agreement',{headers:{'Content-Type':'application/pdf'}});
  }
  if(body?.action==='create_txr_1507_draft'){
   const saved=row(id);saved.client_names=body.clientNames;saved.agreement_data.signer_plan=body.signerPlan;records.set(id,saved);return json({draft:saved});
  }
  if(body?.action==='review_native_representation_signing')return json(proof(r,body.clientEmails));
  if(body?.action==='preview_native_representation_signing')return new Response('%PDF-1.7 original signing packet',{headers:{'Content-Type':'application/pdf','X-HomeOfferFlow-Agreement-Id':id,'X-HomeOfferFlow-Agreement-Version':r.updated_at,'X-HomeOfferFlow-Packet-Fingerprint':'c'.repeat(64)}});
  if(body?.action==='send_native_representation_for_signature'){
   const version=r.updated_at;r.agreement_data.client_emails=[...body.clientEmails];Object.assign(r,{status:'sent',signwell_document_id:'provider-id',signwell_status:'sent',updated_at:'2026-12-08T12:05:00Z'});
   if(lose){lose=false;r.status='draft';r.signwell_status='draft';throw Error('PRIVATE response lost after send');}
   return json({status:'ok',signwell:{ok:true,reviewProtocolVersion:1,agreementId:id,reviewedAgreementVersion:version,formCode:r.form_code,packetFingerprint:'c'.repeat(64),deliveryConfirmed:true,deliveryState:'sent',recipientCount:2,testMode:true,documentId:'provider-id'}});
  }
  if(body?.action==='review_native_representation_recovery'){
   const review=proof(r,r.agreement_data.client_emails);return json({...review,recoveryProtocolVersion:1,documentId:'provider-id',requestFingerprint:'b'.repeat(64),packetFingerprint:'d'.repeat(64),recipients:review.recipients.map(p=>({...p,emailEditable:false,nameEditable:false}))});
  }
  if(body?.action==='preview_native_representation_recovery')return new Response('%PDF-1.7 same original signing packet',{headers:{'Content-Type':'application/pdf','X-HomeOfferFlow-Agreement-Id':id,'X-HomeOfferFlow-Agreement-Version':r.updated_at,'X-HomeOfferFlow-Packet-Fingerprint':'d'.repeat(64),'X-HomeOfferFlow-Document-Id':'provider-id','X-HomeOfferFlow-Request-Fingerprint':'b'.repeat(64)}});
  if(body?.action==='recover_native_representation_for_signature'){
   const version=r.updated_at;Object.assign(r,{status:'sent',signwell_status:'sent',updated_at:'2026-12-08T12:25:00Z'});return json({status:'ok',signwell:{ok:true,reviewProtocolVersion:1,recoveryProtocolVersion:1,requestFingerprint:'b'.repeat(64),agreementId:id,reviewedAgreementVersion:version,formCode:r.form_code,packetFingerprint:'d'.repeat(64),deliveryConfirmed:true,deliveryState:'sent',recipientCount:2,testMode:true,documentId:'provider-id',recovered:true}});
  }
  if(u.pathname==='/api/signwell-status'){
   if(body?.action==='download_completed_pdf')return new Response('%PDF-1.7 signed packet',{headers:{'Content-Type':'application/pdf'}});
   Object.assign(r,{status:state==='completed'?'signed':state,signwell_status:state,updated_at:'2026-12-08T12:10:00Z'});return json({ok:true,agreementId:id,documentId:'provider-id',status:state==='completed'?'Buyer Signatures Complete':state==='draft'?'Draft - not sent':'Awaiting Buyer Signature'});
  }
  throw Error('Unexpected fictional operation: '+u.pathname+' '+body?.action);
 }};
 const runtime=createNativeRepresentationRuntime({client,secureStore,uuid:{v4:()=>requestId,v5:uuidV5},addressRuntime:{createAddressLookup:()=>({dispose(){}})},apiOptions});
 const f={id,values,events,records,runtime,preview:async({action})=>{events.push({preview:action});return action==='preview'?{opened:true}:{dialogOpened:true};},session:()=>runtime.createSession({userId:owner,isCurrent:()=>true}),loseResponse:()=>lose=true,setProviderState:s=>state=s};
 f.create=async session=>{await session.loadSources();const model=session.createInterview('TXR-1507');for(const [key,value]of Object.entries(interviewValues))if(Object.hasOwn(model.getValues(),key))model.set(key,value);return session.save(model.collect());};
 return f;
}
