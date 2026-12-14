import {NATIVE_POLICY_DOCUMENTS} from './web-policies.generated.mjs';
export function createNativePolicyScreen({React,SafeAreaView,ScrollView,View,Text,Pressable,colors}){
 const h=React.createElement,{useRef,useState,useEffect}=React;
 const styles={screen:{flex:1,backgroundColor:colors.paper},header:{padding:20,borderBottomWidth:1,borderColor:colors.line},content:{padding:20},title:{fontSize:24,fontWeight:'700',color:colors.ink,marginBottom:12},heading:{fontSize:20,fontWeight:'700',color:colors.ink,marginTop:20,marginBottom:10},text:{fontSize:16,lineHeight:25,color:colors.ink,marginBottom:14},updated:{fontSize:14,lineHeight:22,color:colors.muted,marginBottom:16},link:{color:colors.gold,textDecorationLine:'underline'},bold:{fontWeight:'700'},italic:{fontStyle:'italic'},button:{minHeight:48,padding:12,borderWidth:1,borderColor:colors.line,borderRadius:8,justifyContent:'center'},label:{fontSize:16,color:colors.ink,fontWeight:'700'}};
 return function NativePolicyScreen({policyId='privacy',onBack,onNavigate,onOpenEmail}){
  const ref=useRef(null),scroll=useRef(null);
  if(ref.current?.id!==policyId){if(ref.current)ref.current.active=false;ref.current={id:policyId,active:true,busy:false};}
  const context=ref.current,current=()=>ref.current===context&&context.active;
  const[notice,setNotice]=useState({context,message:''});const message=notice.context===context?notice.message:'';
  useEffect(()=>{context.active=true;scroll.current?.scrollTo?.({y:0,animated:false});return()=>{context.active=false;};},[context]);
  const document=Object.hasOwn(NATIVE_POLICY_DOCUMENTS,policyId)?NATIVE_POLICY_DOCUMENTS[policyId]:null;
  const follow=async run=>{
   if(!current()||context.busy)return;
   if(run.policy){onNavigate(run.policy);return;}
   if(!run.email||typeof onOpenEmail!=='function')return;
   context.busy=true;setNotice({context,message:''});
   try{await onOpenEmail(run.email);}catch{if(current())setNotice({context,message:'Your email app could not be opened. Email support@homeofferflow.com using the subject shown in this policy.'});}
   finally{context.busy=false;}
  };
  const back=()=>{if(!current())return;context.active=false;onBack();};
  return h(SafeAreaView,{style:styles.screen},h(View,{style:styles.header},h(Text,{accessibilityRole:'header',style:styles.title},document?.title||'Policy unavailable'),h(Pressable,{accessibilityRole:'button',accessibilityLabel:'Back to HomeOfferFlow',onPress:back,style:styles.button},h(Text,{style:styles.label},'Back to HomeOfferFlow'))),
   h(ScrollView,{ref:scroll,contentContainerStyle:styles.content},
    ...(document?document.blocks.filter(b=>b.kind!=='h1').map((block,index)=>h(Text,{key:policyId+'-'+index,selectable:true,accessibilityRole:block.kind==='h2'?'header':undefined,style:block.kind==='h2'?styles.heading:block.kind==='updated'||block.kind==='footer'?styles.updated:styles.text},block.kind==='li'?'• ':null,
      ...block.runs.map((run,i)=>h(Text,{key:i,style:[run.bold&&styles.bold,run.italic&&styles.italic,(run.policy||run.email)&&styles.link],accessibilityRole:run.policy||run.email?'link':undefined,accessibilityHint:run.email?'Opens an email draft in your email app. Review and send it yourself.':run.policy?'Opens this policy inside HomeOfferFlow.':undefined,onPress:run.policy||run.email?()=>follow(run):undefined},run.text)))):
      [h(Text,{key:'missing',style:styles.text},'This policy could not be opened. Go back and try again.')]),
    message?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},message):null));
 };
}
