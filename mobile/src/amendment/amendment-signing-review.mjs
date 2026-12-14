import {projectAmendmentSigningReview,AMENDMENT_SIGNING_PDF_MAX_BYTES} from '../api/amendment-signing-review.mjs';
const valid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)&&!/^0{8}-0{4}-0{4}-0{12}$/.test(value);
const clone=value=>JSON.parse(JSON.stringify(value));
// Recipient/unsigned-PDF review only. Delivery must use its durable coordinator.
export function createAmendmentSigningReview({userId,agreementId,requestId=null,isCurrent,services}){
 if(!valid(userId)||!valid(agreementId)||requestId!==null&&!valid(requestId)||typeof isCurrent!=='function'||['loadAgreement','loadRecipients','prepare','loadPdf','preview'].some(key=>typeof services?.[key]!=='function')||requestId&&typeof services.acknowledgeRecovery!=='function')throw TypeError('Owned amendment review adapters are required.');
 let active=true,busy=false,agreement=null,prepared=null,bytes=null,controller=null,acknowledged=requestId===null;
 const initial=()=>({phase:'idle',clientEmails:[],recipients:[],packet:null,viewed:false,error:null,outputMessage:null});
 let state=initial();const listeners=new Set();
 const current=()=>active&&isCurrent(),erase=()=>{bytes?.fill(0);bytes=null;prepared=null;};
 const snapshot=()=>!current()?{...initial(),phase:'closed',busy:false,agreement:null,recoveryAcknowledged:false}:{...clone(state),busy,recoveryAcknowledged:acknowledged,agreement:agreement?{id:agreement.id,userId:agreement.userId,formCode:agreement.formCode,clientNames:[...agreement.clientNames],version:agreement.version,canEdit:agreement.canEdit===true}:null};
 const emit=()=>{if(current())for(const fn of listeners)try{fn(snapshot());}catch{/* Observers cannot change the resource. */}};
 const owned=row=>row?.id===agreementId&&row.userId===userId&&row.formCode==='TREC-39-11'&&Array.isArray(row.clientNames)&&row.clientNames.length>=2&&row.clientNames.length<=4;
 const unchanged=async()=>{
  const saved=await services.loadAgreement(agreementId,{signal:controller?.signal,isCurrent:current});if(!current())return false;
  if(!owned(saved)||JSON.stringify(saved)!==JSON.stringify(agreement)){erase();agreement=null;state={...initial(),phase:'changed',error:'This amendment changed. Reload it before reviewing recipients or opening the PDF.'};return false;}return true;
 };
 const run=async work=>{
  if(!current()||busy)return false;busy=true;controller=new AbortController();emit();
  try{return await work();}catch{if(current()&&state.phase!=='changed'){erase();state={...state,phase:'error',viewed:false,recipients:[],packet:null,error:'This amendment review could not be confirmed. Reload the same saved amendment. Nothing was sent.'};}return false;}
  finally{controller?.abort();controller=null;busy=false;emit();}
 };
 const acknowledge=async()=>{
  if(acknowledged)return true;if(!state.viewed||!await unchanged()||!current())return false;
  try{await services.acknowledgeRecovery({formCode:'TREC-39-11',requestId,agreementId,expectedVersion:agreement.version});if(!current())return false;acknowledged=true;state={...state,error:null};return true;}
  catch{if(current())state={...state,error:'The PDF opened, but the saved-document reference could not be confirmed. Retry confirmation before starting another amendment.'};return false;}
 };
 return Object.freeze({isCurrent:current,getSnapshot:snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  load(){return run(async()=>{
   erase();agreement=null;state={...initial(),phase:'loading'};emit();
   const saved=await services.loadAgreement(agreementId,{signal:controller.signal,isCurrent:current});if(!current())return false;if(!owned(saved))throw Error();agreement=clone(saved);
   if(saved.documentId||saved.deliveryReserved||!saved.canEdit){state={...state,phase:'tracked',error:'This amendment already has a signing record or cannot be edited. Return to the saved document to check its status.'};return true;}
   const recipients=await services.loadRecipients(agreement,{signal:controller.signal,isCurrent:current});if(!current())return false;
   const verified=projectAmendmentSigningReview(recipients,agreement,userId);if(!await unchanged()||!current())return false;
   state={...initial(),phase:'contacts',clientEmails:verified.recipients.map(()=>''),recipients:verified.recipients};return true;
  });},
  setClientEmail(index,value){if(!current()||busy||state.phase!=='contacts'||!Number.isInteger(index)||index<0||index>=state.clientEmails.length||typeof value!=='string'||value.length>254)return false;state={...state,clientEmails:state.clientEmails.map((email,i)=>i===index?value:email),error:null};emit();return true;},
  prepare(){return run(async()=>{
   if(state.phase!=='contacts')return false;erase();state={...state,error:null,viewed:false,outputMessage:null};let downloaded;
   try{
    if(!await unchanged()||!current())return false;
    const emails=state.clientEmails.map(email=>email.trim());
    const result=await services.prepare(agreement,emails,{signal:controller.signal,isCurrent:current});if(!current())return false;
    const verified=projectAmendmentSigningReview(result,agreement,userId,emails);
    if(!verified.readyForDelivery)throw Error();
    downloaded=await services.loadPdf(agreement,verified,{signal:controller.signal,isCurrent:current});if(!current())return false;
    if(!(downloaded instanceof Uint8Array)||downloaded.length>AMENDMENT_SIGNING_PDF_MAX_BYTES||![37,80,68,70,45].every((value,i)=>downloaded[i]===value))throw Error();
    bytes=downloaded.slice();prepared=verified;if(!await unchanged()||!current())return false;
    state={...state,phase:'review',recipients:verified.recipients,packet:verified.packet,error:null};return true;
   }catch{erase();if(current()&&state.phase!=='changed')state={...state,phase:'contacts',error:'The signing PDF could not be prepared. Verify a different valid email for each Buyer and Seller, then retry. Nothing was sent.'};return false;}
   finally{downloaded?.fill?.(0);}
  });},
  open(action='preview'){return run(async()=>{
   if(state.phase!=='review'||!prepared||!bytes||!['preview','print','share'].includes(action))return false;
   state={...state,error:null,outputMessage:null};let copy;
   try{
    if(!await unchanged()||!current())return false;
    copy=bytes.slice();const result=await services.preview({bytes:copy,action,isCurrent:current});if(!current()||!await unchanged())return false;
    if(action==='preview'){if(result?.opened!==true)throw Error();state={...state,viewed:true};await acknowledge();return true;}
    if(result?.dialogOpened!==true)throw Error();state={...state,outputMessage:action==='print'?'Check your printer or device to confirm printing. No signatures were requested.':'Sharing options opened. Confirm any save or delivery in the app you choose. No signing request was created.'};return true;
   }catch{if(current()&&state.phase!=='changed')state={...state,error:'The PDF action could not be completed. Retry it; signing status is unchanged.'};return false;}
   finally{copy?.fill(0);}
  });},
  acknowledgeRecovery(){return run(acknowledge);},
  editContacts(){if(!current()||busy||state.phase!=='review')return false;erase();state={...state,phase:'contacts',recipients:state.recipients.map(row=>({...row,email:''})),packet:null,viewed:false,error:null,outputMessage:null};emit();return true;},
  dispose(){active=false;controller?.abort();erase();agreement=null;state={...initial(),phase:'closed'};listeners.clear();}
 });
}
