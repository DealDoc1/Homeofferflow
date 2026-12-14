// Native loading/recovery shell. The caller supplies a fixed account-epoch
// session and native document adapters; no website or Linking fallback exists.
export function createOfferInterviewWorkspace({React,SafeAreaView,View,Text,Pressable,ActivityIndicator,OfferInterviewScreen,colors}){
  const h=React.createElement,{useState,useEffect,useRef}=React;
  const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20},title:{color:colors.ink,fontSize:22,fontWeight:'700',marginVertical:12},text:{color:colors.ink,fontSize:16,lineHeight:24},button:{minHeight:48,padding:14,marginVertical:8,borderRadius:8,backgroundColor:colors.accent,justifyContent:'center'},buttonText:{color:colors.accentText,fontWeight:'700',fontSize:16},notice:{padding:16,borderBottomWidth:1,borderColor:colors.line,backgroundColor:colors.card}};
  return function OfferInterviewWorkspace({interview,onClose,onReview,onChooseDocument,onSaved,addressLookup,onPreviewAttachment,onOpenPreparedPacket}){
    const lifetime=useRef({interview,active:true,ackLock:false});
    if(lifetime.current.interview!==interview)lifetime.current={interview,active:true,ackLock:false};
    const token=lifetime.current,isActive=()=>token.active&&lifetime.current===token;
    const [state,setState]=useState({interview,status:'loading'}),[retry,setRetry]=useState(0),[ackBusy,setAckBusy]=useState(false);
    useEffect(()=>{
      let active=true;setAckBusy(false);setState({interview,status:'loading'});
      interview.open().then(source=>{if(active)setState({interview,status:'ready',source});},()=>{if(active)setState({interview,status:'error'});});
      return()=>{active=false;};
    },[interview,retry]);
    useEffect(()=>{token.active=true;return()=>{token.active=false;Promise.resolve().then(()=>{if(!token.active)interview.dispose();});};},[interview]);
    const button=(label,onPress,disabled=false)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityState:{disabled,busy:disabled},disabled,onPress,style:styles.button},h(Text,{style:styles.buttonText},label));
    const close=()=>onClose();
    if(state.interview!==interview||state.status==='loading')return h(SafeAreaView,{style:styles.screen},h(View,{style:styles.content},h(ActivityIndicator,{color:colors.accent}),h(Text,{accessibilityLiveRegion:'polite',style:styles.text},'Loading your offer…'),button('Back to your workspace',close)));
    if(state.status==='error')return h(SafeAreaView,{style:styles.screen},h(View,{style:styles.content},h(Text,{accessibilityRole:'header',style:styles.title},'Your offer could not be opened'),h(Text,{accessibilityLiveRegion:'polite',style:styles.text},'Your saved offer and recovery reference are unchanged. Check your connection and try again.'),button('Try again',()=>setRetry(value=>value+1)),button('Back to your workspace',close)));
    const pending=state.source.recovered;
    const acknowledge=async()=>{
      if(token.ackLock||!isActive())return;token.ackLock=true;setAckBusy(true);
      try{await interview.acknowledgeRecovery();const source=interview.getSnapshot();if(!isActive())return;setState({interview,status:'ready',source});}
      catch{if(isActive())setState(previous=>previous.interview===interview?{...previous,recoveryError:true}:previous);}
      finally{token.ackLock=false;if(isActive())setAckBusy(false);}
    };
    if(state.source.prepared){
      const open=async()=>{
        if(token.ackLock||!isActive()||typeof onOpenPreparedPacket!=='function')return;
        token.ackLock=true;setAckBusy(true);
        try{
          if(pending)await interview.acknowledgeRecovery();
          if(!isActive())return;const saved=interview.getSnapshot();
          await onOpenPreparedPacket({offerId:saved.id,expectedLastUpdated:saved.version});
        }catch{if(isActive())setState(previous=>({...previous,preparedOpenError:true}));}
        finally{token.ackLock=false;if(isActive())setAckBusy(false);}
      };
      return h(SafeAreaView,{style:styles.screen},h(View,{style:styles.content},
        h(Text,{accessibilityRole:'header',style:styles.title},state.source.preparationInProgress?'Your offer is being prepared':'Your saved packet is available'),
        h(Text,{style:styles.text},state.source.preparationInProgress?'Check the saved status before starting another preparation.':'This offer already has a document or signing record. Open its saved packet before making changes.'),
        pending?h(Text,{style:styles.text},'Your previous save was recovered. Opening this packet keeps the existing offer.'):null,
        state.preparedOpenError?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},'The saved packet could not be opened. Your saved offer is unchanged. Try again.'):null,
        typeof onOpenPreparedPacket==='function'?button(ackBusy?'Opening saved packet…':state.source.preparationInProgress?'Check saved packet':'Open saved packet',open,ackBusy):null,
        button('Back to your workspace',close,ackBusy)));
    }
    const save=async payload=>{
      if(!isActive())throw new Error('Offer workspace closed.');
      const receipt=await interview.save(payload);if(!isActive())throw new Error('Offer workspace closed.');
      // A refresh callback failure must never turn a confirmed save into an
      // apparent failed create; the session already holds its ID/version.
      try{await onSaved?.(receipt);}catch{/* saved offers can refresh independently */}
      return receipt;
    };
    const choose=typeof onChooseDocument==='function'?async field=>{if(!isActive())throw new Error('Offer workspace closed.');interview.getSnapshot();const selected=await onChooseDocument(field,{isCurrent:()=>{if(!isActive())return false;interview.getSnapshot();return true;}});if(!isActive())throw new Error('Offer workspace closed.');interview.getSnapshot();return selected;}:undefined;
    const preview=typeof onPreviewAttachment==='function'?async document=>{if(!isActive())throw new Error('Offer workspace closed.');interview.getSnapshot();await onPreviewAttachment(document,{isCurrent:()=>{if(!isActive())return false;interview.getSnapshot();return true;}});if(!isActive())throw new Error('Offer workspace closed.');interview.getSnapshot();}:undefined;
    const review=typeof onReview==='function'?async payload=>{const saved=await save(payload);if(!isActive())throw new Error('Offer workspace closed.');return onReview({...payload,offerId:saved.id,expectedLastUpdated:saved.last_updated});}:undefined;
    return h(SafeAreaView,{style:styles.screen},pending?h(View,{style:styles.notice},h(Text,{accessibilityRole:'header',style:styles.title},'Your last save was recovered'),h(Text,{style:styles.text},'This is your saved draft. Continue it before starting another offer.'),state.recoveryError?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},'The recovery reference could not be cleared. Your draft is safe; try again.'):null,button(ackBusy?'Confirming recovered draft…':'Continue recovered draft',acknowledge,ackBusy)):null,
      h(OfferInterviewScreen,{key:interview.key,role:state.source.role,initialOfferData:state.source.data,profileDefaults:state.source.profileDefaults,onClose:close,onSave:pending?undefined:save,onReview:pending?undefined:review,onChooseDocument:pending?undefined:choose,onPreviewAttachment:preview,addressLookup}));
  };
}
