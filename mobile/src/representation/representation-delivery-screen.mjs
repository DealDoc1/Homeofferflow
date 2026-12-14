export function createRepresentationDeliveryScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,ActivityIndicator,BackHandler,colors,CompletionPartnerPanel,renderDocuments,clientEmailLabel,loadingLabel='Checking representation packet',editActionLabel='Edit listing terms',hasProfessionalRecipient=true,allowUnsignedShare=false}){
 const h=React.createElement,{useState,useEffect,useRef}=React;
 const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20},title:{color:colors.ink,fontSize:22,fontWeight:'700',marginVertical:12},text:{color:colors.ink,fontSize:16,lineHeight:24,marginBottom:10},card:{padding:16,marginVertical:8,backgroundColor:colors.card,borderColor:colors.line,borderWidth:1,borderRadius:10},input:{color:colors.ink,backgroundColor:colors.card,borderColor:colors.line,borderWidth:1,borderRadius:8,minHeight:48,padding:12,fontSize:16,marginBottom:12},button:{minHeight:48,padding:14,marginVertical:6,borderRadius:8,backgroundColor:colors.accent,justifyContent:'center'},label:{color:colors.accentText,fontSize:16,fontWeight:'700'},checkbox:{backgroundColor:colors.card,minHeight:48,padding:12,marginVertical:8,borderWidth:1,borderColor:colors.line,borderRadius:8}};
 return function RepresentationDeliveryScreen({review,onBack,onEdit}){
  const ref=useRef(null);if(ref.current?.review!==review)ref.current={review,active:true};const token=ref.current,current=()=>ref.current===token&&token.active&&review.isCurrent();
  const [snapshot,setSnapshot]=useState(()=>({review,value:review.getSnapshot()}));const state=snapshot.review===review?snapshot.value:review.getSnapshot();
  useEffect(()=>{token.active=true;const off=review.subscribe(value=>{if(current())setSnapshot({review,value});});void review.load();return()=>{token.active=false;off();Promise.resolve().then(()=>{if(!token.active)review.dispose();});};},[review]);
  const back=()=>{if(current()&&!review.getSnapshot().busy)onBack();};
  useEffect(()=>{const listener=BackHandler?.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>listener?.remove();},[review,onBack]);
  if(!current())return null;
  const act=fn=>()=>{if(current()&&!review.getSnapshot().busy)return fn();};
  const button=(label,fn,disabled=false,secondary=false)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityState:{disabled,busy:state.busy},disabled,onPress:act(fn),style:[styles.button,...(secondary?[{backgroundColor:colors.card,borderColor:colors.line,borderWidth:1}]:[]),...(disabled?[{opacity:0.6}]:[])]},h(Text,{style:[styles.label,...(secondary?[{color:colors.ink}]:[])]},label));
  const input=(label,value,onChange,{email=false,maxLength=254}={})=>h(View,{key:label},h(Text,{style:styles.text},label),h(TextInput,{accessibilityLabel:label,value,onChangeText:value=>{if(current()&&!review.getSnapshot().busy)onChange(value);},editable:!state.busy,maxLength,keyboardType:email?'email-address':'default',autoCapitalize:email?'none':'words',autoCorrect:false,placeholderTextColor:colors.muted,selectionColor:colors.accent,style:styles.input}));
  const phase=state.phase,professional=hasProfessionalRecipient?state.recipients.at(-1):null;
  return h(SafeAreaView,{style:styles.screen},h(ScrollView,{contentContainerStyle:styles.content,keyboardShouldPersistTaps:'handled'},
   h(Text,{accessibilityRole:'header',style:styles.title},phase==='completed'?'Signed packet':phase==='sent'?'Sent for signature':'Review and send'),
   state.agreement?h(View,null,h(Text,{style:styles.text},state.agreement.formCode),h(Text,{style:styles.text},state.agreement.clientNames.join(', '))):null,
   state.busy?h(ActivityIndicator,{color:colors.accent,accessibilityLabel:loadingLabel}):null,
   phase==='contacts'?h(View,null,h(Text,{style:styles.text},'Enter one signing email for each client. All signers receive invitations at the same time.'),
    ...state.agreement.clientNames.map((name,index)=>input(clientEmailLabel?clientEmailLabel(state.agreement,name,index,state.recipients[index]):`Client ${index+1} email — ${name}`,state.clientEmails[index],value=>review.setClientEmail(index,value),{email:true})),
    professional?.id==='broker'&&professional.nameEditable?h(View,null,input('Broker signer name',state.brokerName,value=>review.setBroker('name',value),{maxLength:120}),input('Broker signer email',state.brokerEmail,value=>review.setBroker('email',value),{email:true})):
     professional?h(View,{style:styles.card},h(Text,{style:styles.text},professional.label),h(Text,{style:styles.text},professional.name),h(Text,{style:styles.text},professional.email)):null,
    button('Prepare packet for review',()=>review.prepare(),state.busy)):null,
   phase==='review'?h(View,null,h(Text,{style:styles.text},state.recovering?'Review the existing saved signing request. Its documents and recipients stay unchanged.':'Review the full packet and confirm every recipient before sending.'),
    h(Text,{accessibilityRole:'header',style:styles.title},'Documents'),
    ...(renderDocuments?renderDocuments(state.packet,{h,Text,View,styles}):state.packet.included.map(code=>h(Text,{key:code,style:styles.text},code==='IABS'?'Saved IABS — information only, no signature fields':code))),
    h(Text,{style:styles.text},`${state.packet.pageCount} pages`),h(Text,{accessibilityRole:'header',style:styles.title},'Signing recipients'),
    ...state.recipients.map(r=>h(View,{key:r.id,style:styles.card},h(Text,{style:styles.text},r.label),h(Text,{style:styles.text},r.name),h(Text,{style:styles.text},r.email))),
    h(Text,{style:styles.text},'Invitations are simultaneous. Printing or sharing the unsigned packet does not request signatures.'),
    button('Open signing PDF',()=>review.open('preview'),state.busy,state.viewed),button('Print unsigned packet',()=>review.open('print'),state.busy,true),
    allowUnsignedShare?button('Share unsigned packet',()=>review.open('share'),state.busy,true):null,
    state.viewed&&!state.recoveryAcknowledged?button('Confirm saved packet',()=>review.acknowledgeRecovery(),state.busy):null,
    h(Pressable,{accessibilityRole:'checkbox',accessibilityLabel:'I reviewed this packet and the recipient list',accessibilityState:{checked:state.confirmed,disabled:state.busy||!state.viewed},disabled:state.busy||!state.viewed,onPress:act(()=>review.setConfirmed(!state.confirmed)),style:styles.checkbox},h(Text,{style:styles.text},`${state.confirmed?'☑':'☐'} I reviewed this packet and the recipient list.`)),
    button(state.recovering?'Continue saved signing request':'Send to all signers',()=>review.send(),!state.canSend),!state.recovering?button('Edit signing contacts',()=>review.editContacts(),state.busy,true):null):null,
   phase==='sent'?h(Text,{style:styles.text},'The signing request is confirmed. Signers can complete it without waiting for one another.'):null,
   phase==='completed'?h(View,null,h(Text,{style:styles.text},'The completed signed packet is available.'),button('Open signed packet',()=>review.openCompleted('preview'),state.busy),button('Print signed packet',()=>review.openCompleted('print'),state.busy,true),button('Share signed packet',()=>review.openCompleted('share'),state.busy,true)):null,
   phase==='tracked'?h(Text,{style:styles.text},'A signing request is already saved. Check its status before continuing the same request.'):null,
   phase==='tracked'&&state.canRecover?button('Review saved signing request',()=>review.prepareRecovery(),state.busy):null,
   phase==='closed_request'?h(Text,{style:styles.text},'This signing request is closed. It cannot be sent again from this screen.'):null,
   state.testMode===true?h(Text,{style:styles.text},'Test mode — this is not a live signing request.'):null,
   state.agreement?.canEdit&&!state.recoveryPending&&!state.recovering&&['contacts','review','changed','error'].includes(phase)&&typeof onEdit==='function'?button(editActionLabel,()=>onEdit(),state.busy,true):null,
   state.error?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.error):null,
   ['uncertain','tracked','sent','completed','closed_request'].includes(phase)?button('Check signing status',()=>review.checkStatus(),state.busy,['completed','closed_request'].includes(phase)):null,
   ['contacts','review','changed','error'].includes(phase)?button('Reload saved packet',()=>review.load(),state.busy,true):null,
   CompletionPartnerPanel&&state.agreement&&['review','sent','completed'].includes(phase)?h(CompletionPartnerPanel,{key:state.agreement.id,contextKey:state.agreement.id,disabled:state.busy,isCurrent:review.isCurrent}):null,
   button('Back to saved agreement',back,state.busy,true)));
 };
}
