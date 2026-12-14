import {projectPreparedDocument} from '../api/prepared-documents.mjs';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const validId=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const pdfKind=row=>projectPreparedDocument({id:row.id,form_code:row.formCode,client_names:row.clientNames,status:row.status,signwell_status:row.signingStatus,signwell_document_id:row.documentId,updated_at:row.version}).pdfKind;
// This read-only layer never prepares, modifies or sends a document. It retains
// original PDF bytes privately and checks the owned resource before every action.
export function createStandaloneDocumentReview({userId,agreementId,requestId=null,services,isCurrent,formCodes,maxPdfBytes,maxClientNames=2}){
 if(!Number.isInteger(maxClientNames)||maxClientNames<1||maxClientNames>4||!Array.isArray(formCodes)||!formCodes.length||formCodes.some(code=>typeof code!=='string')||!Number.isSafeInteger(maxPdfBytes)||maxPdfBytes<5||!validId(userId)||!validId(agreementId)||requestId!==null&&!validId(requestId)||typeof isCurrent!=='function'||!services?.loadAgreement||!services?.loadPdf||!services?.preview||requestId&&!services?.acknowledgeRecovery)throw TypeError('Owned document review adapters are required.');
 let active=true,busy=false,agreement=null,bytes=null,acknowledged=requestId===null;
 let state={phase:'idle',viewed:false,pdfKind:null,error:null,outputMessage:null};const listeners=new Set();
 const current=()=>active&&isCurrent();
 const erase=()=>{bytes?.fill(0);bytes=null;};
 const owned=row=>!!row&&row.id===agreementId&&row.userId===userId&&formCodes.includes(row.formCode)&&validId(row.sourceId)&&typeof row.sourceRevision==='string'&&!!row.sourceRevision&&Array.isArray(row.clientNames)&&row.clientNames.length>=1&&row.clientNames.length<=maxClientNames&&row.clientNames.every(name=>typeof name==='string')&&!!row.answers&&typeof row.answers==='object'&&!Array.isArray(row.answers)&&typeof row.version==='string'&&!!row.version;
 const identity=row=>JSON.stringify([row.id,row.userId,row.formCode,row.sourceId,row.sourceRevision,row.clientNames,row.answers,row.documentPackage,row.creationFingerprint,row.status,row.signingStatus,row.documentId,row.version]);
 const snapshot=()=>({...state,busy,recoveryAcknowledged:acknowledged,agreement:agreement?{id:agreement.id,userId:agreement.userId,formCode:agreement.formCode,sourceId:agreement.sourceId,sourceRevision:agreement.sourceRevision,clientNames:[...agreement.clientNames],documentPackage:agreement.documentPackage?JSON.parse(JSON.stringify(agreement.documentPackage)):null,status:agreement.status,signingStatus:agreement.signingStatus,version:agreement.version,canEdit:agreement.canEdit===true}:null});
 const emit=()=>{if(current())for(const listener of listeners)try{listener(snapshot());}catch{/* UI listeners cannot alter saved state. */}};
 const run=async task=>{if(!current()||busy)return false;busy=true;emit();try{return await task();}finally{busy=false;emit();}};
 const unchanged=async()=>{
  const row=await services.loadAgreement(agreementId);if(!current())return false;
  if(!owned(row)||identity(row)!==identity(agreement)){
   erase();agreement=null;state={...state,phase:'changed',viewed:false,pdfKind:null,error:'This agreement changed. Reload its current document before continuing.'};return false;
  }return true;
 };
 const acknowledge=async()=>{
  if(acknowledged)return true;
  if(!state.viewed||!await unchanged()||!current())return false;
  try{await services.acknowledgeRecovery({formCode:agreement.formCode,requestId});if(!current())return false;acknowledged=true;state={...state,error:null};return true;}
  catch{if(current())state={...state,error:'The PDF opened, but its recovery reference could not be confirmed. Retry confirmation; do not start another agreement.'};return false;}
 };
 return Object.freeze({
  isCurrent:current,
  getSnapshot:snapshot,
  subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  load(){return run(async()=>{
   erase();agreement=null;state={...state,phase:'loading',viewed:false,pdfKind:null,error:null,outputMessage:null};emit();
   let downloaded;
   try{
    const before=await services.loadAgreement(agreementId);if(!current())return false;if(!owned(before))throw Error('Unavailable owned agreement.');
    const kind=pdfKind(before);
    if(!kind){agreement=before;state={...state,phase:'tracked',error:null};return true;}
    downloaded=await services.loadPdf({agreementId,pdfKind:kind});if(!current())return false;
    if(!(downloaded instanceof Uint8Array)||downloaded.length>maxPdfBytes||![37,80,68,70,45].every((value,index)=>downloaded[index]===value))throw Error('PDF unavailable.');
    agreement=before;bytes=new Uint8Array(downloaded);
    if(!await unchanged()||!current())return false;
    state={...state,phase:'ready',pdfKind:kind,error:null};return true;
   }catch{erase();agreement=null;if(current())state={...state,phase:'error',viewed:false,pdfKind:null,error:'The saved agreement could not be loaded. Your document is unchanged; try again.'};return false;}
   finally{downloaded?.fill?.(0);}
  });},
  open(action='preview'){return run(async()=>{
   if(state.phase!=='ready'||!bytes||!['preview','print','share'].includes(action))return false;
   state={...state,error:null,outputMessage:null};
   let copy;
   try{
    if(!await unchanged()||!current())return false;
    copy=new Uint8Array(bytes);const result=await services.preview({bytes:copy,action,isCurrent:current});if(!current())return false;
    if(action==='preview'){
     if(result?.opened!==true)throw Error('Viewer not confirmed.');
     state={...state,viewed:true};await acknowledge();return true;
    }
    if(result?.dialogOpened!==true)throw Error('Output dialog unconfirmed.');
    state={...state,outputMessage:action==='print'?'Check your device or printer to confirm printing. Signing status is unchanged.':'Sharing options opened. Confirm any save or delivery in the app you choose.'};return true;
   }catch{if(current())state={...state,error:'The PDF action could not be completed. Try again; signing status is unchanged.'};return false;}
   finally{copy?.fill(0);}
  });},
  acknowledgeRecovery(){return run(async()=>{try{return await acknowledge();}catch{if(current())state={...state,error:'The saved agreement could not be checked. Retry confirmation before starting another.'};return false;}});},
  dispose(){active=false;erase();agreement=null;listeners.clear();state={phase:'closed',viewed:false,pdfKind:null,error:null,outputMessage:null};}
 });
}
