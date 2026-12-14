import {isValidAgentEmail} from './magic-link.mjs';

export function createNativeRegistrationScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,ActivityIndicator,KeyboardAvoidingView=View,Platform={OS:'ios'},Keyboard={dismiss(){}},colors}) {
  const {createElement:h,useRef,useState,useEffect}=React;
  const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20,gap:16,flexGrow:1},title:{fontSize:28,fontWeight:'700',color:colors.ink},text:{fontSize:16,lineHeight:24,color:colors.ink},muted:{fontSize:15,lineHeight:22,color:colors.muted},input:{minHeight:48,padding:12,borderWidth:1,borderColor:colors.line,borderRadius:8,color:colors.ink,backgroundColor:colors.card,fontSize:16},button:{minHeight:48,padding:12,borderRadius:8,borderWidth:1,borderColor:colors.line,justifyContent:'center'},label:{fontSize:16,fontWeight:'700',color:colors.ink},error:{color:colors.red,fontSize:15,lineHeight:22}};
  return function NativeRegistrationScreen({onRegister,readCooldown=()=>0,onBack,onTerms,onPrivacy}) {
    const ref=useRef(null);if(!ref.current)ref.current={active:true,busy:false};const context=ref.current;
    const [email,setEmail]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[,tick]=useState(0);
    const current=()=>ref.current===context&&context.active;
    const seconds=readCooldown(email);
    useEffect(()=>{context.active=true;return()=>{context.active=false;};},[context]);
    useEffect(()=>{if(!seconds)return;const timer=setInterval(()=>tick(v=>v+1),1000);return()=>clearInterval(timer);},[seconds>0,email]);
    const submit=async()=>{
      if(!current()||context.busy||readCooldown(email)>0)return;
      if(!isValidAgentEmail(email)){setMessage('Enter a valid email address.');return;}
      if(confirmed!==true){setMessage('Confirm account creation and the Terms of Use before continuing.');return;}
      context.busy=true;setBusy(true);setMessage('');Keyboard.dismiss();
      try{const result=await onRegister({email,confirmed:true});if(current())setMessage(result.message);}
      catch{if(current())setMessage('We couldn’t confirm your account request. Check your inbox before trying again.');}
      finally{context.busy=false;if(current())setBusy(false);}
    };
    const button=(label,action,{disabled=false,primary=false}={})=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityState:{disabled},disabled,onPress:action,style:[styles.button,primary&&{backgroundColor:colors.accent},disabled&&{opacity:0.5}]},h(Text,{style:[styles.label,primary&&{color:colors.accentText}]},label));
    return h(SafeAreaView,{style:styles.screen},h(KeyboardAvoidingView,{style:{flex:1},behavior:Platform.OS==='ios'?'padding':undefined},h(ScrollView,{style:{flex:1},contentContainerStyle:styles.content,keyboardShouldPersistTaps:'handled',keyboardDismissMode:Platform.OS==='ios'?'interactive':'on-drag'},
      h(Text,{accessibilityRole:'header',style:styles.title},'Create your agent account'),
      h(Text,{style:styles.text},'Verify your email, then add your agent details in HomeOfferFlow. Your offers, forms and saved documents stay in the app.'),
      h(Text,{style:styles.text},'Email address'),
      h(TextInput,{accessibilityLabel:'Account email address',value:email,editable:!busy,autoCapitalize:'none',autoCorrect:false,autoComplete:'email',keyboardType:'email-address',placeholder:'you@example.com',placeholderTextColor:colors.muted,style:styles.input,onChangeText:value=>{if(!context.busy){setEmail(value);setConfirmed(false);setMessage('');}},onSubmitEditing:submit}),
      h(Pressable,{accessibilityRole:'checkbox',accessibilityLabel:'Create my account and agree to the Terms of Use',accessibilityState:{checked:confirmed,disabled:busy},disabled:busy,onPress:()=>{if(!context.busy){setConfirmed(!confirmed);setMessage('');}},style:[styles.button,{backgroundColor:confirmed?colors.accent:colors.card}]},h(Text,{style:[styles.text,{color:confirmed?colors.accentText:colors.ink}]},`${confirmed?'✓ ':''}Create my HomeOfferFlow account. I agree to the Terms of Use.`)),
      button('Read Terms of Use',onTerms),button('Read Privacy Policy',onPrivacy),
      busy?h(ActivityIndicator,{accessibilityLabel:'Requesting account link',color:colors.accent}):null,
      message?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},message):null,
      button(busy?'Requesting link…':seconds?`Request another link in ${seconds}s`:'Create account and email sign-in link',submit,{disabled:busy||seconds>0||!confirmed,primary:true}),
      h(Text,{style:styles.muted},'Open the email link on this device to return to HomeOfferFlow. If you already have an account, the same link signs you in.'),
      button('Back to sign in',onBack)
    )));
  };
}
