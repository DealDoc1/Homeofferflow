export function createRepresentationDocumentReviewScreen({React,SafeAreaView,ScrollView,View,Text,Pressable,ActivityIndicator,BackHandler,colors,documentNoun='agreement',editActionLabel='Edit listing terms'}){
 const h=React.createElement,{useState,useEffect,useRef}=React;
 const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20},title:{color:colors.ink,fontSize:22,fontWeight:'700',marginVertical:12},text:{color:colors.ink,fontSize:16,lineHeight:24,marginBottom:12},button:{minHeight:48,padding:14,marginVertical:6,borderRadius:8,backgroundColor:colors.accent,justifyContent:'center'},label:{color:colors.accentText,fontSize:16,fontWeight:'700'}};
 return function RepresentationDocumentReviewScreen({review,onBack,onSend,onEdit,onReviewSigning}){
  const ref=useRef(null);if(ref.current?.review!==review)ref.current={review,active:true};const token=ref.current,current=()=>ref.current===token&&token.active&&review.isCurrent();
  const [snapshot,setSnapshot]=useState(()=>({review,value:review.getSnapshot()}));const state=snapshot.review===review?snapshot.value:review.getSnapshot();
  useEffect(()=>{token.active=true;const unsubscribe=review.subscribe(value=>{if(current())setSnapshot({review,value});});void review.load();return()=>{token.active=false;unsubscribe();Promise.resolve().then(()=>{if(!token.active)review.dispose();});};},[review]);
  const back=()=>{if(current()&&!review.getSnapshot().busy)onBack();};
  useEffect(()=>{const listener=BackHandler?.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>listener?.remove();},[review,onBack]);
  if(!current())return null;
  const button=(label,action,disabled=false)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityState:{disabled,busy:state.busy},disabled,onPress:()=>{if(current()&&!review.getSnapshot().busy)return action();},style:styles.button},h(Text,{style:styles.label},label));
  const signed=state.pdfKind==='completed',ready=state.phase==='ready';
  return h(SafeAreaView,{style:styles.screen},h(ScrollView,{contentContainerStyle:styles.content},
   h(Text,{accessibilityRole:'header',style:styles.title},signed?`Signed ${documentNoun}`:`Saved ${documentNoun}`),
   state.agreement?h(View,null,h(Text,{style:styles.text},state.agreement.formCode),h(Text,{style:styles.text},state.agreement.clientNames.join(', '))):null,
   state.agreement?.documentPackage?.informationNotice?h(Text,{style:styles.text},'General Information and Notice to Consumers (TXR-1506)'):null,
   state.agreement?.documentPackage?.includeAgentIabs?h(Text,{style:styles.text},'Saved IABS — information only, no signature fields'):null,
   state.busy?h(ActivityIndicator,{color:colors.accent,accessibilityLabel:`Checking saved ${documentNoun}`}):null,
   ready?h(View,null,
    h(Text,{style:styles.text},signed?'Your completed signed PDF is available.':`Open the saved PDF to review the ${documentNoun}. Printing and sharing do not request signatures.`),
    button(signed?'Open signed PDF':`Open ${documentNoun} PDF`,()=>review.open('preview'),state.busy),
    button(signed?`Print signed ${documentNoun}`:`Print unsigned ${documentNoun}`,()=>review.open('print'),state.busy),
    button(signed?`Share signed ${documentNoun}`:`Share unsigned ${documentNoun}`,()=>review.open('share'),state.busy),
    state.viewed&&!state.recoveryAcknowledged?button('Confirm recovered agreement',()=>review.acknowledgeRecovery(),state.busy):null):null,
   ready&&!signed&&state.agreement?.canEdit&&typeof onEdit==='function'?button(editActionLabel,()=>onEdit(),state.busy):null,
   ready&&!signed&&typeof onSend==='function'?button('Review recipients and send',()=>onSend(),state.busy):null,
   ready&&!signed&&state.agreement?.canEdit&&typeof onReviewSigning==='function'?button('Review signing recipients',()=>onReviewSigning(),state.busy):null,
   state.phase==='tracked'?h(Text,{style:styles.text},'This agreement has a signing record. Refresh to check for a completed PDF.'):null,
   state.error?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.error):null,
   state.outputMessage?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.outputMessage):null,
   button(`Refresh saved ${documentNoun}`,()=>review.load(),state.busy),button(`Back to ${documentNoun}`,back,state.busy)));
 };
}
