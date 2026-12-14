import {createRepresentationDeliveryReview} from '../../src/representation/representation-delivery-review.mjs';
import {createRepresentationDeliveryRecovery} from '../../src/data/representation-delivery-recovery.mjs';
import {projectRepresentationSource} from '../../src/api/representation-drafts.mjs';
import {owner,row} from './representation-fixtures.mjs';
export const deliveryId='22222222-2222-4222-8222-222222222222';
export const tick=()=>new Promise(r=>setImmediate(r));
export function deliveryFixture(overrides={},requestId=null){
 const raw=row(deliveryId);raw.agreement_data.signer_plan='clients_and_associate';const source=projectRepresentationSource(raw,{userId:owner,agreementId:deliveryId}),events=[],buffers=[],values=new Map();let current=true;
 const storage={getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{events.push(['store',value]);values.set(key,value);},removeItem:async key=>{events.push(['clear']);values.delete(key);}};
 const recovery=createRepresentationDeliveryRecovery({storage});
 const recipients=()=>[{id:'1',name:source.clientNames[0],email:'',label:'Client 1',emailEditable:true},{id:'associate',name:'QA Agent',email:'agent@example.test',label:'Associate signer (your account)',emailEditable:false}];
 const proof=()=>({reviewProtocolVersion:1,agreementId:deliveryId,agreementVersion:source.version,formCode:source.formCode,applySigningOrder:false,packetFingerprint:'a'.repeat(64),recipients:recipients(),packet:{pageCount:2,included:[source.formCode],informationOnly:[],pending:[],otherDocuments:[]}});
 const makePdf=()=>{const data=new TextEncoder().encode('%PDF-1.7 original private packet');buffers.push(data);return data;};
 const services={recovery,loadAgreement:async()=>{events.push(['read']);return structuredClone(source);},loadRecipients:async()=>{events.push(['recipients']);return proof();},prepare:async(a,contacts)=>{events.push(['prepare',structuredClone(contacts)]);const r=proof();r.readyForDelivery=true;r.recipients[0].email=contacts.clientEmails[0].trim();return{...r,deliveryContacts:structuredClone(contacts)};},loadPdf:async()=>{events.push(['pdf']);return makePdf();},send:async()=>{events.push(['send']);Object.assign(source,{status:'sent',documentId:'provider-id',version:'2026-12-08T12:05:00Z'});return{agreementId:deliveryId,documentId:'provider-id',deliveryState:'sent',confirmed:true,testMode:true};},checkStatus:async()=>{events.push(['status']);return{agreementId:deliveryId,documentId:source.documentId,deliveryState:source.status==='signed'?'signed':source.status==='draft'?'draft':'sent',agreement:structuredClone(source)};},loadCompletedPdf:async()=>{events.push(['completed-pdf']);return makePdf();},preview:async({action})=>{events.push([action]);return action==='preview'?{opened:true}:{dialogOpened:true};},acknowledgeCreate:async input=>events.push(['ack',input]),...overrides};
 const make=()=>createRepresentationDeliveryReview({userId:owner,agreementId:deliveryId,requestId,services,isCurrent:()=>current});
 const f={source,events,buffers,values,storage,recovery,services,make,model:make(),setCurrent:v=>current=v};
 f.ready=async()=>{await f.model.load();f.model.setClientEmail(0,'client@example.test');await f.model.prepare();await f.model.open('preview');f.model.setConfirmed(true);return f;};
 return f;
}
