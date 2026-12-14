// Private packet bytes live only in this account-bound review session. Services
// own validation, allowance accounting, document sources and signer selection.
export function createOfferPacketReview({input,iabs=null,services,isCurrent=()=>true,resume=false}){
 if(!input?.offerId||input.expectedLastUpdated===undefined||!services?.prepare||!services?.manifest||!services?.preview||!services?.send)throw new TypeError('Saved packet and native review services are required.');
 const clone=value=>JSON.parse(JSON.stringify(value));
 const original={offerId:input.offerId,expectedLastUpdated:input.expectedLastUpdated,uploadedDisclosureDocs:clone(input.uploadedDisclosureDocs||[]),...(input.expectedSignedDisclosure?{expectedSignedDisclosure:clone(input.expectedSignedDisclosure)}:{})};
 const profile=iabs?{id:iabs.id,updated_at:iabs.updated_at}:null;
 let active=true,busy=false,bytes=null,receipt=null,manifest=null;
 let state={phase:resume?'saved':'draft',includeIabs:false,retryLocked:false,viewed:false,reviewed:false,recipients:[],pendingDocuments:[],readyForDelivery:false,error:null};
 const listeners=new Set(),current=()=>active&&isCurrent();
 const snapshot=()=>{if(!current())throw new Error('Packet review closed.');return clone({...state,busy});};
 const emit=()=>{if(current())for(const fn of listeners)fn(snapshot());};
 const bound=()=>({offerId:receipt.id,expectedLastUpdated:receipt.last_updated,packetFingerprint:receipt.packetFingerprint});
 const matches=value=>value?.offerId===receipt.id&&value.last_updated===receipt.last_updated&&value.packetFingerprint===receipt.packetFingerprint;
 const setManifest=value=>{if(!current())throw new Error('Packet review closed.');if(!matches(value))throw new Error('Packet version changed.');manifest=clone(value);state={...state,recipients:manifest.recipients,pendingDocuments:manifest.pendingDocuments,readyForDelivery:manifest.readyForDelivery};};
 async function run(work){if(!current()||busy)return false;busy=true;emit();try{return await work();}finally{busy=false;emit();}}
 async function loadManifest(){setManifest(await services.manifest(bound()));}
 function prepared(value){
  if(value?.id!==original.offerId||!value.last_updated||!/^[0-9a-f]{64}$/.test(value.packetFingerprint||'')||!(value.bytes instanceof Uint8Array)||value.packetGenerated!==true||value.usageRecorded!==true||value.signaturesRequested!==false)throw new Error('Packet preparation not confirmed.');
  bytes?.fill(0);bytes=new Uint8Array(value.bytes);receipt={id:value.id,last_updated:value.last_updated,packetFingerprint:value.packetFingerprint};
  state={...state,phase:'prepared',viewed:false,reviewed:false,readyForDelivery:false,error:null,pendingDocuments:[...(value.pendingDocuments||[])]};
 }
 return {
  getState:snapshot,
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  chooseIabs(value){if(!current()||busy||state.phase!=='draft'||state.retryLocked||!profile)return false;state={...state,includeIabs:value===true};emit();return true;},
  prepare(){return run(async()=>{
   if(state.phase!=='draft')return false;
   state={...state,phase:'preparing',retryLocked:true,error:null};emit();
   try{const value=await services.prepare({...clone(original),includeIabs:state.includeIabs,expectedIabs:state.includeIabs?profile:null});if(!current())return false;prepared(value);}
   catch{if(current())state={...state,phase:'preparation-unconfirmed',error:'Check the saved packet before trying again. Preparation may have completed and recorded its packet use.'};return false;}
   // A recipient read failure does not undo a confirmed, accounted preparation.
   try{await loadManifest();}catch{if(current())state={...state,error:'Your packet is prepared. Refresh its recipients before sending.'};}
   return current();
  });},
  recover(){return run(async()=>{
   if(typeof services.recover!=='function')return false;
   const previous=state.phase;state={...state,phase:'recovering',reviewed:false,readyForDelivery:false,error:null};emit();
   try{
    const value=await services.recover();if(!current())return false;
    if(value?.offerId!==original.offerId||value.expectedLastUpdated===undefined)throw new Error('Saved identity changed.');
    if(value.kind==='prepared'){
     if(typeof value.expectedLastUpdated!=='string'||!value.expectedLastUpdated||!/^[0-9a-f]{64}$/.test(value.packetFingerprint||'')||!(value.bytes instanceof Uint8Array)||value.bytes.length<5||value.bytes.length>5*1024*1024||![37,80,68,70,45].every((b,i)=>value.bytes[i]===b))throw new Error('Saved PDF unconfirmed.');
     bytes?.fill(0);bytes=new Uint8Array(value.bytes);receipt={id:value.offerId,last_updated:value.expectedLastUpdated,packetFingerprint:value.packetFingerprint};
     state={...state,phase:'prepared',viewed:false,reviewed:false,error:null};setManifest(value.manifest);return true;
    }
    if(!['draft','signing','tracked','pending'].includes(value.kind))throw new Error('Saved status unconfirmed.');
    bytes?.fill(0);bytes=null;receipt=null;manifest=null;
    state={...state,viewed:false,reviewed:false,recipients:[],pendingDocuments:[],readyForDelivery:false};
    if(value.kind==='draft'){
     const unchanged=!resume&&value.expectedLastUpdated===original.expectedLastUpdated;
     state={...state,phase:unchanged?'draft':'draft-changed',error:unchanged?'Your saved draft is available. You can retry the same packet preparation.':'The saved draft changed. Reopen it before preparing a packet.'};
    }else state={...state,phase:value.kind==='pending'?'pending':'tracked',error:null};
    return true;
   }catch{if(current())state={...state,phase:previous,readyForDelivery:false,error:'The saved packet could not be confirmed. Check again before preparing or sending.'};return false;}
  });},
  refreshRecipients(){return run(async()=>{if(state.phase!=='prepared')return false;try{await loadManifest();if(!current())return false;state={...state,error:null,reviewed:false};return true;}catch{if(current())state={...state,reviewed:false,readyForDelivery:false,error:'Refresh the saved packet and its recipients before sending.'};return false;}});},
  outputPdf(action){return run(async()=>{
   if(!['print','share'].includes(action)||state.phase!=='prepared'||!bytes)return false;
   state={...state,outputMessage:null,error:null};emit();
   try{const result=await services.preview({bytes:new Uint8Array(bytes),isCurrent:current,action});if(!current())return false;if(result?.dialogOpened!==true)throw new Error('Output dialog unconfirmed.');state={...state,outputMessage:action==='print'?'Check your device or printer to confirm printing. Signing status is unchanged.':'Sharing options opened. Confirm any save or delivery in the app you choose.'};return true;}
   catch{if(current())state={...state,error:action==='print'?'Printing was cancelled or unavailable. You can reopen print options.':'Sharing options could not be opened. Try again.'};return false;}
  });},
  openPdf(){return run(async()=>{if(state.phase!=='prepared'||!bytes)return false;try{const result=await services.preview({bytes:new Uint8Array(bytes),isCurrent:current});if(!current())return false;if(result?.opened!==true)throw new Error('Viewer not confirmed.');state={...state,viewed:true,error:null};return true;}catch{if(current())state={...state,viewed:false,reviewed:false,error:'The PDF could not be opened. Try opening it again before sending.'};return false;}});},
  acknowledge(value){if(!current()||busy||state.phase!=='prepared'||!state.viewed||!manifest||!state.readyForDelivery)return false;state={...state,reviewed:value===true};emit();return true;},
  send(){return run(async()=>{
   if(state.phase!=='prepared'||!state.viewed||!state.reviewed||!manifest||!state.readyForDelivery)return false;
   const reviewedRecipients=JSON.stringify(manifest.recipients);
   state={...state,phase:'checking',error:null};emit();
   try{await loadManifest();if(JSON.stringify(manifest.recipients)!==reviewedRecipients)throw new Error('Recipients changed.');if(!current())return false;if(!state.readyForDelivery)throw new Error('Existing signing request.');}
   catch{if(current())state={...state,phase:'prepared',reviewed:false,readyForDelivery:false,error:'The saved packet changed or already has a signing request. Check its saved status.'};return false;}
   state={...state,phase:'sending'};emit();
   try{const result=await services.send(bound());if(!current())return false;if(result?.offerId!==receipt.id||result.confirmed!==true||!['sent','signed'].includes(result.deliveryState))throw new Error('Delivery unconfirmed.');state={...state,phase:'sent',readyForDelivery:false,documentId:result.documentId,deliveryState:result.deliveryState,error:null};return true;}
   catch{if(current())state={...state,phase:'delivery-unconfirmed',readyForDelivery:false,reviewed:false,error:'Delivery could not be confirmed. Check the saved signing status before retrying.'};return false;}
  });},
  dispose(){active=false;bytes?.fill(0);bytes=null;original.uploadedDisclosureDocs=[];manifest=null;receipt=null;listeners.clear();}
 };
}
