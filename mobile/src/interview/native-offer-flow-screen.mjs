export function createNativeOfferFlowScreen({React,OfferInterviewWorkspace,PacketReviewScreen,OfferReviewScreen,SavedDisclosureChoiceScreen,BackHandler}){
 const h=React.createElement,{useState,useEffect}=React;
 return function NativeOfferFlowScreen({flow,onClose,onOpenCompletedPdf,onOpenUnsignedPdf,onRefreshStatus}){
  const [snapshot,setSnapshot]=useState(()=>({flow,state:flow.getState()}));
  useEffect(()=>{setSnapshot({flow,state:flow.getState()});return flow.subscribe(state=>setSnapshot({flow,state}));},[flow]);
  const state=snapshot.flow===flow?snapshot.state:flow.getState();
  useEffect(()=>{
   if(['interview','detail'].includes(state.phase)||!BackHandler?.addEventListener)return;
   const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{
    // Ignore callbacks from an older phase or a disposed account/route. Read
    // busy from the live controller, not the last rendered snapshot.
    let live,controllerState;
    try{
     live=flow.getState();
     if(live.phase!==state.phase)return true;
     const controller=live.phase==='review'?live.review:live.phase==='disclosures'?live.choice:null;
     controllerState=controller?.getState();
    }catch{return true;}
    if(!controllerState?.busy)onClose();return true;
   });return()=>subscription.remove();
  },[flow,state.phase,onClose]);
  if(state.phase==='interview')return h(OfferInterviewWorkspace,{interview:flow.interview,onClose,onReview:flow.review,onOpenPreparedPacket:flow.resumePacket,onSaved:flow.saved,addressLookup:flow.addressLookup,onChooseDocument:flow.onChooseDocument,onPreviewAttachment:flow.onPreviewAttachment});
  if(state.phase==='disclosures')return h(SavedDisclosureChoiceScreen,{choice:state.choice,onClose,onOpenSaved:flow.openSaved});
  if(state.phase==='review')return h(PacketReviewScreen,{review:state.review,iabsAvailable:state.iabsAvailable,onClose,onCheckSaved:flow.openSaved});
  return h(OfferReviewScreen,{review:state.detail,onBack:onClose,onRetry:flow.openSaved,onOpenCompletedPdf,onOpenUnsignedPdf,onRefreshStatus});
 };
}
