import {SIGN_IN_HELP as help}from'./sign-in-help.generated.mjs';
export function createNativeSignInHelpScreen({React,SafeAreaView,ScrollView,View,Text,Pressable,colors}){
 const h=React.createElement,{useState,useRef,useEffect}=React;
 const styles={screen:{flex:1,backgroundColor:colors.paper},header:{padding:20,borderBottomWidth:1,borderColor:colors.line},content:{padding:20},title:{fontSize:23,fontWeight:'700',color:colors.ink,marginBottom:12},heading:{fontSize:20,fontWeight:'700',color:colors.ink,marginTop:18,marginBottom:10},text:{fontSize:16,lineHeight:25,color:colors.ink,marginBottom:12},muted:{fontSize:14,lineHeight:22,color:colors.muted,marginBottom:12},button:{minHeight:48,padding:14,borderWidth:1,borderColor:colors.line,borderRadius:8,marginVertical:6,justifyContent:'center'},label:{fontSize:16,fontWeight:'700',color:colors.ink},primary:{backgroundColor:colors.accent},primaryLabel:{color:colors.accentText}};
 return function NativeSignInHelpScreen({onBack,onPrivacy,onOpenEmail}){
  const token=useRef({active:true,busy:false}).current,[state,setState]=useState({busy:false,error:''});
  useEffect(()=>{token.active=true;return()=>{token.active=false;};},[]);
  const close=()=>{if(!token.active)return;token.active=false;onBack();};
  const contact=async()=>{if(!token.active||token.busy)return;token.busy=true;setState({busy:true,error:''});try{await onOpenEmail(help.emailUrl);}catch{if(token.active)setState({busy:false,error:'Your email app could not be opened. Use the support address and subject shown here.'});}finally{token.busy=false;if(token.active)setState(old=>({...old,busy:false}));}};
  const button=(label,action,{primary=false,disabled=false}={})=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityState:{disabled,busy:label==='Open a support email draft'&&state.busy},disabled,onPress:()=>{if(token.active&&!disabled)return action();},style:[styles.button,primary&&styles.primary]},h(Text,{style:[styles.label,primary&&styles.primaryLabel]},label));
  return h(SafeAreaView,{style:styles.screen,onAccessibilityEscape:close},h(View,{style:styles.header},h(Text,{accessibilityRole:'header',style:styles.title},help.title),button('Back to HomeOfferFlow',close)),h(ScrollView,{contentContainerStyle:styles.content},h(Text,{style:styles.text},help.intro),
   ...help.sections.map((s,i)=>h(View,{key:i},h(Text,{accessibilityRole:'header',style:styles.heading},s.title),...s.paragraphs.map((p,j)=>h(Text,{key:j,selectable:true,style:styles.text},p)))),
   h(Text,{accessibilityRole:'header',style:styles.heading},'Contact support'),h(Text,{selectable:true,style:styles.text},help.supportEmail),h(Text,{selectable:true,style:styles.text},'Subject: '+help.supportSubject),
   h(Text,{style:styles.muted},'You can read this help without signing in. The email button opens a draft for you to review and send.'),state.error?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.error):null,
   button('Open a support email draft',contact,{primary:true,disabled:state.busy}),button('Read Privacy Policy',()=>{token.active=false;onPrivacy();})
  ));
 };
}
