const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const valid=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const clone=value=>JSON.parse(JSON.stringify(value));
export function createStandaloneDeliveryReview({formCodes,maxPdfBytes,projectSigningReview,projectRecoveryReview,userId,agreementId,requestId=null,services,isCurrent,maxClientNames=2}){
 if(!Number.isInteger(maxClientNames)||maxClientNames<1||maxClientNames>4||!Array.isArray(formCodes)||!formCodes.length||!Number.isSafeInteger(maxPdfBytes)||maxPdfBytes<5||typeof projectSigningReview!=='function'||typeof projectRecoveryReview!=='function'||!valid(userId)||!valid(agreementId)||requestId!==null&&!valid(requestId)||typeof isCurrent!=='function'||['loadAgreement','loadRecipients','prepare','loadPdf','send','checkStatus','preview'].some(key=>typeof services?.[key]!=='function')||!services?.recovery?.read||!services.recovery.submit||!services.recovery.release||requestId&&!services.acknowledgeCreate)throw TypeError('Native document delivery adapters are required.');
 let active=true,busy=false,agreement=null,choices=null,prepared=null,bytes=null,pending=false,acknowledged=requestId===null,clientEmails=[],brokerName='',brokerEmail='';
 let state={phase:'idle',recovering:false,viewed:false,confirmed:false,error:null,testMode:null};const listeners=new Set();
 const current=()=>active&&isCurrent(),erase=()=>{bytes?.fill(0);bytes=null;prepared=null;};
 const owned=row=>row?.id===agreementId&&row.userId===userId&&formCodes.includes(row.formCode)&&typeof row.version==='string'&&!!row.version&&Array.isArray(row.clientNames)&&row.clientNames.length>=1&&row.clientNames.length<=maxClientNames&&row.answers&&typeof row.answers==='object';
 const identity=row=>JSON.stringify([row.id,row.userId,row.formCode,row.sourceId,row.sourceRevision,row.clientNames,row.answers,row.documentPackage,row.creationFingerprint,row.status,row.signingStatus,row.documentId,row.version]);
 const context=()=>({userId,formCode:agreement.formCode,agreementId,isCurrent:current});
 const snapshot=()=>!current()?{phase:'closed',busy:false,agreement:null,recipients:[],clientEmails:[],brokerName:'',brokerEmail:'',packet:null,viewed:false,confirmed:false,canSend:false,error:null}:({...state,busy,recoveryPending:pending,recoveryAcknowledged:acknowledged,agreement:agreement?{id:agreement.id,formCode:agreement.formCode,clientNames:[...agreement.clientNames],status:agreement.status,version:agreement.version,canEdit:agreement.canEdit===true}:null,recipients:clone((prepared||choices)?.recipients||[]),packet:prepared?clone(prepared.packet):null,clientEmails:[...clientEmails],brokerName,brokerEmail,canSend:state.phase==='review'&&state.viewed&&state.confirmed&&acknowledged&&!busy,canRecover:state.phase==='tracked'&&['draft','failed'].includes(agreement?.status)&&!!services.prepareRecovery&&!!services.loadRecoveryPdf&&!!services.recoverSend&&!busy});
 const emit=()=>{if(current())for(const listener of listeners)try{listener(snapshot());}catch{}};
 const run=async task=>{if(!current()||busy)return false;busy=true;emit();try{return await task();}finally{busy=false;emit();}};
 const changed=()=>{erase();choices=null;state={...state,phase:'changed',viewed:false,confirmed:false,error:'This packet changed. Reload its current document and contacts before continuing.'};};
 const unchanged=async()=>{const row=await services.loadAgreement(agreementId);if(!current())return false;if(!owned(row)||identity(row)!==identity(agreement)){changed();return false;}return true;};
 const contacts=()=>({clientEmails:[...clientEmails],...(choices?.recipients.at(-1)?.id==='broker'&&choices.recipients.at(-1).nameEditable?{brokerSigner:{name:brokerName,email:brokerEmail}}:{})});
 const loadContacts=async row=>{
  const result=await services.loadRecipients(row);if(!current())return false;
  choices=projectSigningReview(result,row,userId);agreement=row;
  clientEmails=choices.recipients.slice(0,row.clientNames.length).map(r=>r.email);
  const broker=choices.recipients.at(-1);brokerName=broker.id==='broker'?broker.name:'';brokerEmail=broker.id==='broker'?broker.email:'';
  state={...state,phase:'contacts',recovering:false,viewed:false,confirmed:false,error:null};return true;
 };
 const acknowledge=async()=>{
  if(acknowledged)return true;if(!state.viewed||!await unchanged()||!current())return false;
  try{await services.acknowledgeCreate({formCode:agreement.formCode,requestId});if(!current())return false;acknowledged=true;state={...state,error:null};return true;}
  catch{if(current())state={...state,error:'The packet opened, but its saved reference could not be confirmed. Retry confirmation before sending.'};return false;}
 };
 const finish=async result=>{
  if(!owned(result.agreement)||result.agreementId!==agreementId||result.documentId!==result.agreement.documentId||!['sent','signed','void','draft'].includes(result.deliveryState)||(result.deliveryState==='sent'?!['sent','signed'].includes(result.agreement.status):result.agreement.status!==result.deliveryState))throw Error('Status not confirmed.');
  agreement=result.agreement;erase();choices=null;clientEmails=[];brokerName='';brokerEmail='';
  state={...state,phase:{sent:'sent',signed:'completed',void:'closed_request',draft:'tracked'}[result.deliveryState],viewed:false,confirmed:false,error:null};
  if(pending&&['sent','signed','void'].includes(result.deliveryState)){
   try{await services.recovery.release(context());if(!current())return false;pending=false;}
   catch{if(current())state={...state,error:'Signing status is confirmed, but this device still has a recovery reference. Check status again to clear it.'};}
  }
  return true;
 };
 return Object.freeze({
  isCurrent:current,getSnapshot:snapshot,subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
  load(){return run(async()=>{
   erase();agreement=null;choices=null;clientEmails=[];brokerName='';brokerEmail='';state={...state,phase:'loading',recovering:false,viewed:false,confirmed:false,error:null};emit();
   try{const row=await services.loadAgreement(agreementId);if(!current())return false;if(!owned(row))throw Error('Agreement unavailable.');agreement=row;
    const saved=await services.recovery.read(context());if(!current())return false;if(saved&&saved!==agreementId)throw Error('Another pending request.');pending=!!saved;
    if(pending){state={...state,phase:'uncertain',error:'A send was started for this saved packet. Check its status before continuing.'};return true;}
    if(row.documentId){state={...state,phase:row.status==='signed'?'completed':'tracked'};return true;}
    if(row.deliveryReserved){state={...state,phase:'uncertain',error:'A signing attempt is already reserved, but its provider reference is unconfirmed. Check this same saved request; do not start a replacement.'};return true;}
    return await loadContacts(row);
   }catch{if(current())state={...state,phase:'error',error:'This saved packet could not be checked. Reload it before sending.'};return false;}
  });},
  setClientEmail(index,value){if(!current()||busy||state.phase!=='contacts'||!Number.isInteger(index)||index<0||index>=clientEmails.length||typeof value!=='string'||value.length>254)return false;clientEmails[index]=value;state={...state,error:null};emit();return true;},
  setBroker(field,value){const broker=choices?.recipients.at(-1);if(!current()||busy||state.phase!=='contacts'||broker?.id!=='broker'||!broker.nameEditable||!['name','email'].includes(field)||typeof value!=='string'||value.length>(field==='name'?120:254))return false;if(field==='name')brokerName=value;else brokerEmail=value;state={...state,error:null};emit();return true;},
  prepare(){return run(async()=>{
   if(state.phase!=='contacts')return false;erase();state={...state,error:null,viewed:false,confirmed:false};let downloaded;
   try{if(!await unchanged()||!current())return false;const selected=contacts(),result=await services.prepare(agreement,selected);if(!current())return false;
    const projected=projectSigningReview(result,agreement,userId);if(projected.readyForDelivery!==true||projected.recipients.slice(0,agreement.clientNames.length).some((r,i)=>r.email.trim().toLowerCase()!==selected.clientEmails[i].trim().toLowerCase()))throw Error('Contacts not confirmed.');
    if(selected.brokerSigner){const broker=projected.recipients.at(-1);if(broker.name!==selected.brokerSigner.name.trim()||broker.email.trim().toLowerCase()!==selected.brokerSigner.email.trim().toLowerCase())throw Error('Broker changed.');}
    prepared={...projected,deliveryContacts:clone(selected)};downloaded=await services.loadPdf(agreement,prepared);if(!current())return false;
    if(!(downloaded instanceof Uint8Array)||downloaded.length>maxPdfBytes||![37,80,68,70,45].every((v,i)=>downloaded[i]===v))throw Error('PDF not confirmed.');
    bytes=new Uint8Array(downloaded);if(!await unchanged()||!current())return false;state={...state,phase:'review'};return true;
   }catch{erase();if(current()&&state.phase!=='changed')state={...state,phase:'contacts',error:'The packet could not be prepared. Check each client email and the required broker contact, then try again.'};return false;}
   finally{downloaded?.fill?.(0);}
  });},
  prepareRecovery(){return run(async()=>{
   if(state.phase!=='tracked'||!['draft','failed'].includes(agreement?.status)||!agreement?.documentId||!services.prepareRecovery||!services.loadRecoveryPdf||!services.recoverSend)return false;
   erase();state={...state,viewed:false,confirmed:false,error:null,recovering:false};let downloaded;
   try{if(!await unchanged()||!current())return false;
    const result=await services.prepareRecovery(agreement);if(!current())return false;
    prepared=projectRecoveryReview(result,agreement,userId);
    downloaded=await services.loadRecoveryPdf(agreement,prepared);if(!current())return false;
    if(!(downloaded instanceof Uint8Array)||downloaded.length>maxPdfBytes||![37,80,68,70,45].every((v,i)=>downloaded[i]===v))throw Error('Existing PDF not confirmed.');
    bytes=new Uint8Array(downloaded);if(!await unchanged()||!current())return false;
    state={...state,phase:'review',recovering:true};return true;
   }catch{erase();if(current()&&state.phase!=='changed')state={...state,phase:'tracked',recovering:false,error:'This saved request could not be verified yet. Check signing status before trying again. Changed documents or contacts require a new agreement.'};return false;}
   finally{downloaded?.fill?.(0);}
  });},
  open(action='preview'){return run(async()=>{
   if(state.phase!=='review'||!bytes||!['preview','print','share'].includes(action))return false;let copy;
   try{if(!await unchanged()||!current())return false;copy=new Uint8Array(bytes);const result=await services.preview({bytes:copy,action,isCurrent:current});if(!current())return false;
    if(action==='preview'){if(result?.opened!==true)throw Error('Viewer not confirmed.');if(!await unchanged()||!current())return false;state={...state,viewed:true};await acknowledge();}
    else if(result?.dialogOpened!==true)throw Error('Output not confirmed.');return true;
   }catch{if(current()&&state.phase!=='changed')state={...state,error:'The PDF action could not be completed. No signature invitation was requested by this action.'};return false;}
   finally{copy?.fill(0);}
  });},
  acknowledgeRecovery(){return run(()=>acknowledge());},
  setConfirmed(value){if(!current()||busy||state.phase!=='review'||typeof value!=='boolean'||value&&!state.viewed)return false;state={...state,confirmed:value};emit();return true;},
  editContacts(){if(!current()||busy||state.phase!=='review'||prepared?.recoveryProtocolVersion===1)return false;erase();state={...state,phase:'contacts',viewed:false,confirmed:false,error:null};emit();return true;},
  send(){return run(async()=>{
   if(state.phase!=='review'||!state.viewed||!state.confirmed||!acknowledged||!prepared)return false;
   try{if(!await unchanged()||!current())return false;pending=true;
    const result=await services.recovery.submit(context(),async more=>{if(!await unchanged()||!current())throw Error('Packet changed.');return prepared.recoveryProtocolVersion===1?services.recoverSend(agreement,prepared,more):services.send(agreement,prepared,more);});if(!current())return false;
    if(result?.confirmed!==true||result.agreementId!==agreementId||!['sent','signed'].includes(result.deliveryState)||typeof result.documentId!=='string'||!result.documentId||prepared.recoveryProtocolVersion===1&&(result.recovered!==true||result.documentId!==prepared.documentId))throw Error('Delivery not confirmed.');
    state={...state,phase:'sent',testMode:result.testMode,error:null};erase();choices=null;clientEmails=[];brokerName='';brokerEmail='';
    try{const row=await services.loadAgreement(agreementId);if(!current())return false;if(!owned(row)||row.documentId!==result.documentId||!['sent','signed'].includes(row.status))throw Error('Saved receipt unconfirmed.');await finish({...result,agreement:row});}
    catch{if(current())state={...state,error:'Delivery is confirmed. Check status to finish updating this device’s recovery reference.'};}
    return current();
   }catch{erase();choices=null;if(current())state={...state,phase:'uncertain',viewed:false,confirmed:false,error:'Delivery could not be confirmed. Check this existing packet’s status before continuing.'};return false;}
  });},
  checkStatus(){return run(async()=>{
   erase();choices=null;state={...state,viewed:false,confirmed:false,error:null,recovering:false};
   try{const row=await services.loadAgreement(agreementId);if(!current())return false;if(!owned(row))throw Error('Agreement unavailable.');agreement=row;
    const saved=await services.recovery.read(context());if(!current())return false;if(saved&&saved!==agreementId)throw Error('Other pending request.');pending=!!saved;
    if(!row.documentId&&row.deliveryReserved){state={...state,phase:'uncertain',error:'The existing signing attempt has no confirmed provider reference. Keep this saved request for verification; do not create a replacement.'};return true;}
    if(!row.documentId){const loaded=await loadContacts(row);if(loaded&&pending)state={...state,error:'Delivery is not confirmed. Review this same saved packet and its contacts again before an explicit Send.'};return loaded;}
    const result=await services.checkStatus(agreementId);if(!current())return false;return await finish(result);
   }catch{if(current())state={...state,phase:'uncertain',error:'The current signing status could not be confirmed. The saved request is kept; check again before sending.'};return false;}
  });},
  openCompleted(action='preview'){return run(async()=>{
   if(state.phase!=='completed'||!services.loadCompletedPdf||!['preview','print','share'].includes(action))return false;let downloaded,copy;
   try{if(!await unchanged()||!current()||agreement.status!=='signed')return false;downloaded=await services.loadCompletedPdf(agreementId);if(!current())return false;if(!(downloaded instanceof Uint8Array)||downloaded.length>maxPdfBytes||![37,80,68,70,45].every((v,i)=>downloaded[i]===v))throw Error('Signed PDF unavailable.');if(!await unchanged()||!current())return false;
    copy=new Uint8Array(downloaded);const result=await services.preview({bytes:copy,action,isCurrent:current});if(!current())return false;if(action==='preview'?result?.opened!==true:result?.dialogOpened!==true)throw Error('Output not confirmed.');return true;
   }catch{if(current())state={...state,error:'The signed PDF could not be opened. Check status and try again.'};return false;}
   finally{downloaded?.fill?.(0);copy?.fill(0);}
  });},
  dispose(){active=false;erase();agreement=null;choices=null;clientEmails=[];brokerName='';brokerEmail='';listeners.clear();}
 });
}
