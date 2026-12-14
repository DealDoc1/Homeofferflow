// One native route owns one fixed account/epoch and its interview/review. No
// browser dependency, document generation or delivery occurs during navigation.
export function createNativeOfferFlow({runtime,userId,mode='new',offerId=null,profileDefaults=null,isCurrent=()=>true,loadIabs,loadDetail,onSaved=()=>{}}){
 let active=true,busy=false,review=null,choice=null,revision=0;
 const current=()=>active&&isCurrent(),check=()=>{if(!current())throw new Error('Offer workspace closed.');};
 const interview=runtime.createSession({userId,mode,offerId,profileDefaults,isCurrent:current});
 const addressLookup=runtime.createAddressLookup({userId,isCurrent:current});
 const onChooseDocument=runtime.createDocumentChooser({isCurrent:current}),onPreviewAttachment=runtime.createDocumentPreview({isCurrent:current});
 let state={phase:'interview',interview};const listeners=new Set();
 const emit=()=>{if(current())for(const fn of listeners)fn({...state});};
 const packet=async(input,{resume=false}={})=>{
  check();if(busy)return false;busy=true;const request=++revision;
  try{
   const iabs=resume?null:await loadIabs();check();if(request!==revision)return false;
   const next=runtime.createPacketReview({userId,input,iabs,resume,isCurrent:()=>current()&&request===revision});
   choice?.dispose();choice=null;review?.dispose();review=next;state={phase:'review',review:next,iabsAvailable:!!iabs,offerId:input.offerId};emit();return true;
  }finally{busy=false;}
 };
 const openSaved=async()=>{
  check();if(busy)return false;busy=true;const request=++revision,id=state.offerId;
  // Do not invalidate a prepared controller merely to read details: its send
  // consent is intentionally discarded when this route transitions away.
  choice?.dispose();choice=null;review?.dispose();review=null;state={phase:'detail',offerId:id,detail:{status:'loading',offer:{id}}};emit();
  try{const detail=await loadDetail({id});check();if(request!==revision)return false;state={phase:'detail',offerId:id,detail:{status:'ready',offer:{id},detail}};emit();return true;}
  catch{if(current()&&request===revision){state={phase:'detail',offerId:id,detail:{status:'error',offer:{id},error:'The saved offer could not be loaded. Try again.'}};emit();}return false;}
  finally{busy=false;}
 };
 return {interview,addressLookup,onChooseDocument,onPreviewAttachment,
  getState(){check();return {...state};},subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  review:input=>{
    check();if(busy)return Promise.resolve(false);
    if(typeof runtime.createDisclosureChoice!=='function')return packet(input);
    choice?.dispose();choice=runtime.createDisclosureChoice({userId,input,isCurrent:current,onComplete:packet});
    state={phase:'disclosures',choice,offerId:input.offerId};emit();return Promise.resolve(true);
  },resumePacket:input=>packet(input,{resume:true}),openSaved,
  saved:async receipt=>{check();await onSaved(receipt);check();},
  dispose(){active=false;revision++;choice?.dispose();choice=null;review?.dispose();review=null;interview.dispose();listeners.clear();}
 };
}
