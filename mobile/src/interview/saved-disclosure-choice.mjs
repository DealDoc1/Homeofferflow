// Reviewed/signed disclosure choice holds preview bytes privately. Draft saves
// contain source identities only; actual signed bytes are retrieved server-side.
export function createSavedDisclosureChoice({userId,input,services,isCurrent=()=>true}){
 if(!input?.offerId||input.expectedLastUpdated===undefined||!input.data||typeof input.data!=='object'||['list','reviewed','signed','preview','save','finish'].some(key=>typeof services?.[key]!=='function'))throw new TypeError('Saved offer and disclosure adapters are required.');
 const clone=value=>JSON.parse(JSON.stringify(value)),original=clone(input),keys=['purchaseSellerDisclosureId','purchaseSellerDisclosureRevision','purchaseSellerDisclosureFingerprint','purchaseSellerDisclosureSummary','purchaseSignedDisclosureId','purchaseSignedDisclosureSha256','purchaseSignedDisclosureSummary'];
 let active=true,busy=false,preview=null,next=null;
 let state={phase:'choose',loaded:false,candidates:[],selected:null,viewed:false,reviewed:false,error:null,existingSelection:keys.some(key=>original.data?.[key]!==undefined)};
 const listeners=new Set(),current=()=>active&&isCurrent(),snapshot=()=>{if(!current())throw Error('Disclosure choice closed.');return clone({...state,busy});},emit=()=>{if(current())for(const fn of listeners)fn(snapshot());};
 const property=Object.fromEntries(['address','city','state','zip'].map(key=>[key,original.data?.[key]||'']));
 const clear=()=>{preview?.bytes?.fill(0);preview=null;};
 async function run(work){if(!current()||busy)return false;busy=true;emit();try{return await work();}finally{busy=false;emit();}}
 async function finish(){try{const result=await services.finish(next);return result!==false;}catch{if(current())state={...state,phase:'saved',error:'Your choice is saved. Continue to packet review when your connection is available.'};return false;}}
 async function save(selection){
  const data=clone(original.data);for(const key of keys)delete data[key];
  if(selection?.kind==='reviewed')Object.assign(data,{purchaseSellerDisclosureId:selection.id,purchaseSellerDisclosureRevision:selection.revision,purchaseSellerDisclosureFingerprint:selection.fingerprint,purchaseSellerDisclosureSummary:{ownerId:userId,propertyAddress:state.selected.propertyAddress,sellerNames:state.selected.sellerNames,recipients:state.selected.recipients}});
  if(selection?.kind==='signed')Object.assign(data,{purchaseSignedDisclosureId:selection.id,purchaseSignedDisclosureSha256:selection.sha256,purchaseSignedDisclosureSummary:{ownerId:userId,propertyAddress:state.selected.propertyAddress}});
  state={...state,phase:'saving',error:null};emit();
  try{
   const receipt=JSON.stringify(data)===JSON.stringify(original.data)?{id:original.offerId,last_updated:original.expectedLastUpdated}:await services.save({data,offerId:original.offerId,expectedLastUpdated:original.expectedLastUpdated});
   if(!current())return false;if(receipt.id!==original.offerId||typeof receipt.last_updated!=='string'||!receipt.last_updated)throw Error('Unconfirmed save.');
   next={...original,data,expectedLastUpdated:receipt.last_updated};delete next.expectedSignedDisclosure;
   if(selection?.kind==='signed')next.expectedSignedDisclosure={id:selection.id,sha256:selection.sha256};
   state={...state,phase:'saved',error:null};emit();return finish();
  }catch{if(current())state={...state,phase:'save-unconfirmed',error:'The disclosure choice save could not be confirmed. Reopen this saved offer before preparing a packet.'};return false;}
 }
 return {
  getState:snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  load(){return run(async()=>{if(state.phase!=='choose')return false;try{const rows=await services.list(property);if(!current())return false;clear();state={...state,loaded:true,candidates:rows,selected:null,viewed:false,reviewed:false,error:null};return true;}catch{if(current())state={...state,error:'Saved disclosures could not be loaded. Try again or continue without adding one.'};return false;}});},
  choose(id){return run(async()=>{if(state.phase!=='choose')return false;const candidate=state.candidates.find(row=>row.id===id);if(!candidate)return false;
   if(original.uploadedDisclosureDocs?.some(doc=>doc.type==='seller_disclosure')){state={...state,error:'A seller disclosure is already attached. Remove that copy in the interview before choosing another.'};return false;}
   clear();state={...state,selected:null,viewed:false,reviewed:false,error:null};
   try{const result=await services[candidate.kind]({offerId:original.offerId,disclosureId:id,property});if(!current())return false;if(result.selection?.id!==id||result.selection.kind!==candidate.kind||!(result.bytes instanceof Uint8Array))throw Error('Unconfirmed selection.');preview=result;state={...state,selected:{...candidate,recipients:clone(result.recipients)},error:null};return true;}
   catch{if(current())state={...state,error:'This disclosure is not ready for this offer. Choose another or continue without it.'};return false;}
  });},
  openPdf(){return run(async()=>{if(state.phase!=='choose'||!preview)return false;try{const result=await services.preview({bytes:new Uint8Array(preview.bytes),isCurrent:current});if(!current())return false;if(result?.opened!==true)throw Error('Viewer unconfirmed.');state={...state,viewed:true,error:null};return true;}catch{if(current())state={...state,viewed:false,reviewed:false,error:'The disclosure PDF could not be opened. Try again before including it.'};return false;}});},
  acknowledge(value){if(!current()||busy||!state.viewed||state.phase!=='choose')return false;state={...state,reviewed:value===true};emit();return true;},
  include(){return run(async()=>state.phase==='choose'&&state.reviewed&&preview?save(preview.selection):false);},
  without(){return run(async()=>state.phase==='choose'?save(null):false);},
  continue(){return run(async()=>state.phase==='saved'?finish():false);},
  dispose(){active=false;clear();original.uploadedDisclosureDocs=[];original.data={};next=null;listeners.clear();}
 };
}
