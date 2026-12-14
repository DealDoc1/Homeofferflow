export function createCompletionPartnerPanel({React,View,Text,Pressable,Image,colors,loadPartner,openContact}){
 const h=React.createElement,{useState,useEffect,useRef}=React;
 const styles={card:{marginTop:20,padding:16,borderWidth:1,borderColor:colors.line,borderRadius:12,backgroundColor:colors.card},title:{fontSize:20,fontWeight:'700',color:colors.ink,marginBottom:12},text:{fontSize:16,lineHeight:24,color:colors.ink,marginBottom:10},muted:{fontSize:14,lineHeight:21,color:colors.muted,marginBottom:10},badge:{fontSize:14,color:colors.gold,marginBottom:10},button:{minHeight:48,padding:12,borderWidth:1,borderColor:colors.line,borderRadius:8,marginTop:10},label:{fontSize:16,color:colors.ink,fontWeight:'600'},portrait:{width:64,height:64,borderRadius:32,marginBottom:12},logo:{width:160,height:60,marginBottom:12}};
 return function CompletionPartnerPanel({contextKey,disabled=false,isCurrent=()=>true}){
  const ref=useRef(null),disabledRef=useRef(disabled);disabledRef.current=disabled;
  if(!ref.current||ref.current.key!==contextKey){if(ref.current){ref.current.active=false;ref.current.controller?.abort();}ref.current={key:contextKey,active:true,busy:false};}
  const context=ref.current,current=()=>context.active&&ref.current===context&&isCurrent();
  const [snapshot,setSnapshot]=useState({key:contextKey,phase:'idle',partner:null,hiddenImages:[],message:''});
  const state=snapshot.key===contextKey?snapshot:{key:contextKey,phase:'idle',partner:null,hiddenImages:[],message:''};
  const run=async(kind)=>{
   if(!current()||context.busy||disabledRef.current)return;context.busy=true;
   const controller=new AbortController();context.controller=controller;
   setSnapshot({...state,phase:kind==='load'?'loading':'opening',message:''});
   try{
    if(kind==='load'){const partner=await loadPartner({signal:controller.signal});if(current())setSnapshot({key:contextKey,phase:'ready',partner,hiddenImages:[],message:''});}
    else{await openContact(state.partner,kind);if(current())setSnapshot({...state,phase:'ready',message:''});}
   }catch{if(current())setSnapshot({...state,phase:state.partner?'ready':'error',message:kind==='load'?'Partner information is unavailable right now. Try again or choose a provider independently.':'The contact action could not be opened. Please try again.'});}
   finally{context.busy=false;if(context.controller===controller)context.controller=null;}
  };
  // Public, bounded lookup can finish across React effect replay; unmounted/changed contexts discard it.
  useEffect(()=>{context.active=true;if(!disabled&&state.phase==='idle')void run('load');return()=>{context.active=false;};},[context,disabled]);
  if(!current())return null;
  const busy=disabled||['loading','opening'].includes(state.phase);
  const button=(label,kind,hint)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityHint:hint,accessibilityState:{disabled:busy,busy:['loading','opening'].includes(state.phase)},disabled:busy,onPress:()=>run(kind),style:styles.button},h(Text,{style:styles.label},label));
  const partner=state.partner;
  const image=(kind,uri,label)=>uri&&!state.hiddenImages.includes(kind)?h(Image,{source:{uri},accessibilityLabel:label,accessible:true,resizeMode:'contain',style:kind==='headshot'?styles.portrait:styles.logo,onError:()=>{if(current())setSnapshot(old=>({...old,hiddenImages:[...new Set([...old.hiddenImages,kind])]}));}}):null;
  return h(View,{style:styles.card},h(Text,{accessibilityRole:'header',style:styles.title},'Local partners'),
   h(Text,{style:styles.muted},'You may choose any qualified provider independently. Confirm qualifications, availability, pricing and terms directly.'),
   state.phase==='idle'||state.phase==='error'?button(state.phase==='error'?'Retry partner information':'View Premier partner','load','Loads the approved public Premier profile. Your offer and contact details are not shared.'):null,
   state.phase==='loading'?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},'Loading partner information…'):null,
   partner?h(View,null,image('headshot',partner.headshot,partner.contact||'Company representative'),image('logo',partner.logo,`${partner.name} logo`),h(Text,{accessibilityRole:'header',style:styles.title},partner.name),h(Text,{style:styles.muted},[partner.category,partner.market].filter(Boolean).join(' · ')),h(Text,{style:styles.badge},`Sponsored · ${partner.placement}`),partner.description?h(Text,{style:styles.text},partner.description):null,partner.contact?h(Text,{selectable:true,style:styles.text},partner.contact):null,
    partner.website?button(partner.websiteLabel,'website','Opens the partner website in your browser.'):null,
    partner.phone?button(partner.contact?`Call ${partner.contact}`:'Call partner','phone','Opens your phone app. No call is placed automatically.'):null):null,
   state.phase==='ready'&&!partner?h(Text,{style:styles.text},'No Premier partner is available right now. You may choose any qualified provider independently.'):null,
   state.message?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.message):null);
 };
}
