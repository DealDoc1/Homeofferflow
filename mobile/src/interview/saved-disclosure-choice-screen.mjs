export function createSavedDisclosureChoiceScreen({React,SafeAreaView,ScrollView,View,Text,Pressable,colors}){
 const h=React.createElement,{useState,useEffect}=React;
 const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20},title:{fontSize:24,fontWeight:'700',color:colors.ink,marginBottom:16},text:{fontSize:16,lineHeight:24,color:colors.ink,marginBottom:12},button:{minHeight:48,padding:14,marginVertical:8,borderRadius:8,backgroundColor:colors.accent},label:{color:colors.accentText,fontWeight:'700',fontSize:16}};
 return function SavedDisclosureChoiceScreen({choice,onClose,onOpenSaved}){
  const [snapshot,setSnapshot]=useState(()=>({choice,state:choice.getState()}));useEffect(()=>{setSnapshot({choice,state:choice.getState()});return choice.subscribe(state=>setSnapshot({choice,state}));},[choice]);const state=snapshot.choice===choice?snapshot.state:choice.getState();
  const button=(label,action,disabled=state.busy)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityState:{disabled},disabled,onPress:action,style:styles.button},h(Text,{style:styles.label},label));
  return h(SafeAreaView,{style:styles.screen},h(ScrollView,{contentContainerStyle:styles.content},
   h(Text,{accessibilityRole:'header',style:styles.title},'Seller’s disclosure'),
   h(Text,{style:styles.text},'Use a matching seller-reviewed disclosure for signing, reuse a seller-signed copy for buyer acknowledgment, or continue with the PDFs you attached.'),
   state.existingSelection?h(Text,{style:styles.text},'A saved disclosure was previously selected. Review the current copy again, or choose to continue without it.'):null,
   state.phase==='choose'?h(View,null,
    button('Find matching saved disclosures',()=>choice.load()),
    state.loaded&&!state.candidates.length?h(Text,{style:styles.text},'No seller-reviewed or seller-signed disclosure was found for this property in your latest 100 saved disclosures. You can continue without adding one.'):null,
    ...state.candidates.map(row=>h(View,{key:row.id},button(`${row.propertyAddress} — ${row.sellerNames.join(', ')} — ${row.kind==='signed'?'Seller-signed':'Seller-reviewed'}`,()=>choice.choose(row.id)))),
    state.selected?h(View,null,
     h(Text,{style:styles.text},`Selected: ${state.selected.propertyAddress}`),
     state.selected.kind==='signed'?h(Text,{style:styles.text},'Seller signatures and audit pages stay unchanged. Buyers acknowledge receipt in the offer packet.'):h(View,null,...state.selected.recipients.map((row,index)=>h(Text,{key:index,style:styles.text},`${row.role}: ${row.name} — ${row.email}`))),
     button('Open disclosure PDF',()=>choice.openPdf()),
     h(Pressable,{accessibilityRole:'checkbox',accessibilityLabel:'I reviewed the disclosure PDF',accessibilityState:{checked:state.reviewed,disabled:state.busy||!state.viewed},disabled:state.busy||!state.viewed,onPress:()=>choice.acknowledge(!state.reviewed),style:styles.button},h(Text,{style:styles.label},`${state.reviewed?'☑':'☐'} I reviewed the disclosure PDF`)),
     button('Include this saved disclosure',()=>choice.include(),state.busy||!state.reviewed)):null,
    button('Continue without a saved disclosure',()=>choice.without())):null,
   state.phase==='saving'?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},'Saving your disclosure choice…'):null,
   state.phase==='saved'?button('Continue to packet review',()=>choice.continue()):null,
   state.error?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.error):null,
   state.phase==='save-unconfirmed'&&onOpenSaved?button('Open saved offer',onOpenSaved):null,
   button('Back to your workspace',onClose)));
 };
}
