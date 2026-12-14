// Native-only packet actions. No automatic preparation, sending or navigation.
export function createOfferPacketReviewScreen({React,SafeAreaView,ScrollView,View,Text,Pressable,colors}){
 const h=React.createElement,{useEffect,useState}=React;
 const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20},title:{fontSize:24,fontWeight:'700',color:colors.ink,marginBottom:16},text:{fontSize:16,lineHeight:24,color:colors.ink,marginBottom:12},card:{padding:16,backgroundColor:colors.card,borderRadius:10,marginVertical:8},button:{minHeight:48,padding:14,marginVertical:8,borderRadius:8,backgroundColor:colors.accent,justifyContent:'center'},label:{color:colors.accentText,fontWeight:'700',fontSize:16}};
 return function OfferPacketReviewScreen({review,iabsAvailable=false,onClose,onCheckSaved}){
  const [snapshot,setSnapshot]=useState(()=>({review,value:review.getState()}));
  useEffect(()=>{setSnapshot({review,value:review.getState()});return review.subscribe(value=>setSnapshot({review,value}));},[review]);
  const state=snapshot.review===review?snapshot.value:review.getState(),busy=state.busy;
  // Native callbacks can outlive their rendered enabled state. Recheck the
  // owned controller before navigation or actions, including the pre-redraw gap.
  const invoke=(action,disabled=false)=>{
   let live;try{live=review.getState();}catch{return false;}
   if(disabled||live.busy||live.phase!==state.phase)return false;
   return action();
  };
  const button=(label,action,disabled=false,extra={})=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityState:{disabled,busy:busy&&disabled},disabled,onPress:()=>invoke(action,disabled),style:[styles.button,disabled?{opacity:0.5}:null],...extra},h(Text,{style:styles.label},label));
  const checkbox=(label,checked,action,disabled=false)=>h(Pressable,{accessibilityRole:'checkbox',accessibilityLabel:label,accessibilityState:{checked,disabled},disabled,onPress:()=>invoke(action,disabled),style:styles.button},h(Text,{style:styles.label},`${checked?'☑':'☐'} ${label}`));
  return h(SafeAreaView,{style:styles.screen},h(ScrollView,{contentContainerStyle:styles.content},
   h(Text,{accessibilityRole:'header',style:styles.title},'Review your offer packet'),
   h(Text,{style:styles.text},'Prepare your documents, open the PDF, then confirm the recipients before sending for signature.'),
   state.phase==='draft'?h(View,null,
    h(Text,{style:styles.text},'Preparing this packet records its normal packet use on your existing plan. It does not email documents or invite signers.'),
    iabsAvailable?checkbox('Include my saved IABS',state.includeIabs,()=>review.chooseIabs(!state.includeIabs),busy||state.retryLocked):h(Text,{style:styles.text},'To include an IABS, attach it in the interview or save one in your profile.'),
    button('Prepare packet',()=>review.prepare(),busy)):null,
   ['preparing','checking','sending','recovering'].includes(state.phase)?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.phase==='preparing'?'Preparing your packet…':state.phase==='checking'||state.phase==='recovering'?'Checking the saved packet…':'Sending invitations…'):null,
   state.pendingDocuments.includes('seller_disclosure')?h(Text,{style:styles.text},'Seller’s disclosure is pending and is not included in this packet. Complete it separately before relying on it.'):null,
   state.recipients.length?h(View,{style:styles.card},h(Text,{accessibilityRole:'header',style:styles.text},'Signature recipients'),...state.recipients.map(person=>h(View,{key:person.id},h(Text,{style:styles.text},`${person.name}\n${person.email}`))),h(Text,{style:styles.text},'All recipients receive their invitations at the same time.')):null,
   state.phase==='prepared'?h(View,null,
    button('Open packet PDF',()=>review.openPdf(),busy),
    typeof review.outputPdf==='function'?h(View,null,button('Print unsigned packet',()=>review.outputPdf('print'),busy),button('Share unsigned packet',()=>review.outputPdf('share'),busy),h(Text,{style:styles.text},'Unsigned copy for review or hand signatures. Printing or sharing does not send signature invitations or confirm PDF review.')):null,
    state.outputMessage?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.outputMessage):null,
    button('Refresh recipients',()=>review.refreshRecipients(),busy),
    checkbox('I reviewed the PDF and signature recipients',state.reviewed,()=>review.acknowledge(!state.reviewed),busy||!state.viewed||!state.readyForDelivery),
    button('Send for signature',()=>review.send(),busy||!state.reviewed||!state.readyForDelivery)):null,
   state.phase==='saved'?h(Text,{style:styles.text},'Check the saved packet to reopen its existing documents. This does not prepare it again or send invitations.'):null,
   state.phase==='tracked'?h(Text,{style:styles.text},'This saved offer has an existing document or signing record. Open its saved status before taking another action.'):null,
   state.phase==='pending'?h(Text,{style:styles.text},'This packet is still being prepared. Check again shortly; no new preparation was started.'):null,
   state.phase==='sent'?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.deliveryState==='signed'?'The saved signing request is complete.':'Signature invitations were sent.'):null,
   state.error?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.error):null,
   typeof review.recover==='function'?button('Check saved packet',()=>review.recover(),busy):typeof onCheckSaved==='function'&&state.phase!=='draft'?button('Check saved packet',()=>onCheckSaved(),busy):null,
   typeof onCheckSaved==='function'&&['tracked','sent','draft-changed'].includes(state.phase)?button('Open saved offer',onCheckSaved,busy):null,
   button('Back to your workspace',onClose,busy)));
 };
}
