export function createAmendmentSigningReviewScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,ActivityIndicator,BackHandler,colors}){
 const h=React.createElement,{useState,useEffect,useRef}=React;
 const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20,paddingBottom:40},title:{color:colors.ink,fontSize:23,fontWeight:'700',marginBottom:14},text:{color:colors.ink,fontSize:16,lineHeight:24,marginBottom:12},muted:{color:colors.muted,fontSize:14,lineHeight:22,marginBottom:12},card:{backgroundColor:colors.card,borderColor:colors.line,borderWidth:1,borderRadius:10,padding:16,marginBottom:12},input:{color:colors.ink,backgroundColor:colors.paper,borderColor:colors.line,borderWidth:1,borderRadius:8,padding:12,minHeight:48,fontSize:16,marginBottom:14},button:{backgroundColor:colors.accent,borderRadius:8,padding:14,minHeight:48,marginBottom:12},label:{color:colors.accentText,fontSize:16,fontWeight:'700'}};
 return function AmendmentSigningReviewScreen({review,onBack,onEdit}){
  const ref=useRef(null);if(ref.current?.review!==review)ref.current={review,active:true};const token=ref.current,current=()=>token.active&&ref.current===token&&review.isCurrent();
  const [snapshot,setSnapshot]=useState(()=>({review,value:review.getSnapshot()})),state=snapshot.review===review?snapshot.value:review.getSnapshot();
  useEffect(()=>{token.active=true;const off=review.subscribe(value=>{if(current())setSnapshot({review,value});});void review.load();return()=>{token.active=false;off();Promise.resolve().then(()=>{if(!token.active)review.dispose();});};},[review]);
  const back=()=>{if(current()&&!review.getSnapshot().busy)onBack();};
  useEffect(()=>{const listener=BackHandler?.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>listener?.remove();},[review,onBack]);
  if(!current())return null;
  const button=(label,action,disabled=state.busy)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityState:{disabled,busy:state.busy},disabled,onPress:()=>{if(current()&&!review.getSnapshot().busy&&!disabled)return action();},style:[styles.button,disabled&&{opacity:.55}]},h(Text,{style:styles.label},label));
  return h(SafeAreaView,{style:styles.screen,onAccessibilityEscape:back},h(ScrollView,{contentContainerStyle:styles.content,keyboardShouldPersistTaps:'handled'},
   h(Text,{accessibilityRole:'header',style:styles.title},'Review amendment recipients'),
   h(Text,{style:styles.muted},'Verify each Buyer and Seller email and the complete amendment PDF. This review does not send invitations or request signatures.'),
   state.agreement?h(Text,{style:styles.text},state.agreement.clientNames.join(', ')):null,
   state.busy?h(ActivityIndicator,{color:colors.accent,accessibilityLabel:'Checking saved amendment review'}):null,
   state.phase==='contacts'?h(View,null,...state.recipients.map((row,index)=>h(View,{key:row.id,style:styles.card},
    h(Text,{style:styles.text},`${row.label} — ${row.name}`),h(TextInput,{accessibilityLabel:`${row.label} signing email — ${row.name}`,value:state.clientEmails[index]||'',editable:!state.busy,keyboardType:'email-address',autoCapitalize:'none',autoCorrect:false,maxLength:254,placeholder:'Email address',placeholderTextColor:colors.muted,style:styles.input,onChangeText:value=>{if(current()&&!review.getSnapshot().busy)review.setClientEmail(index,value);}}))),
    button('Prepare amendment PDF for review',()=>review.prepare())):null,
   state.phase==='review'?h(View,null,
    h(Text,{accessibilityRole:'header',style:styles.title},'Amendment signing PDF'),h(Text,{style:styles.text},`TREC-39-11 · ${state.packet.pageCount} pages`),
    ...state.recipients.map(row=>h(View,{key:row.id,style:styles.card},h(Text,{style:styles.text},row.label),h(Text,{style:styles.text},row.name),h(Text,{style:styles.text},row.email))),
    h(Text,{style:styles.muted},'Only the listed Buyers and Sellers are signing recipients. The broker’s final acceptance area remains blank.'),
    button('Open amendment signing PDF',()=>review.open('preview')),button('Print unsigned amendment',()=>review.open('print')),button('Share unsigned amendment',()=>review.open('share')),
    state.viewed?h(Text,{style:styles.text},'The current signing PDF was opened. No signing request was created.'):null,
    state.viewed&&!state.recoveryAcknowledged?button('Confirm saved amendment reference',()=>review.acknowledgeRecovery()):null,
    button('Change signing emails',()=>review.editContacts())):null,
   state.error?h(Text,{style:{...styles.text,color:colors.red},accessibilityLiveRegion:'polite'},state.error):null,
   state.outputMessage?h(Text,{style:styles.text,accessibilityLiveRegion:'polite'},state.outputMessage):null,
   state.agreement?.canEdit&&['contacts','review','error'].includes(state.phase)&&typeof onEdit==='function'?button('Edit amendment terms',()=>onEdit()):null,
   ['error','changed','tracked','contacts','review'].includes(state.phase)?button('Reload saved amendment review',()=>review.load()):null,
   button('Back to saved amendment',back)));
 };
}
