export function createPacketUsageCard({React,View,Text,Pressable,colors}){
 const {createElement:h,useState,useRef,useEffect}=React;
 return function PacketUsageCard({onLoad}){
  const [view,setView]=useState(null),ref=useRef(null);
  if(!ref.current||ref.current.onLoad!==onLoad){if(ref.current)ref.current.active=false;ref.current={onLoad,active:true,busy:false};}
  const token=ref.current,current=()=>token.active&&ref.current===token,state=view?.token===token?view:{phase:'idle',usage:null};
  useEffect(()=>{token.active=true;return()=>{token.active=false;};},[onLoad]);
  const load=async()=>{
   if(!current()||token.busy)return;token.busy=true;const usage=state.usage;
   setView({token,phase:'loading',usage});
   try{const next=await onLoad({isCurrent:current});if(current())setView({token,phase:'ready',usage:next});}
   catch{if(current())setView({token,phase:'error',usage});}
   finally{token.busy=false;}
  };
  const text=value=>h(Text,{style:{color:colors.ink,fontSize:15,lineHeight:23,marginBottom:6}},value);
  const loading=state.phase==='loading';
  return h(View,{style:{marginTop:16}},h(Text,{accessibilityRole:'header',style:{color:colors.ink,fontSize:18,fontWeight:'700',marginBottom:8}},'Packet allowance'),
   state.usage?h(View,null,text('Usage month: '+state.usage.billingMonth+' (UTC)'),text(`${state.usage.used} generated · ${state.usage.reserved} reserved · ${state.usage.limit} monthly allowance`),text(`${state.usage.remaining} packets remaining`)):null,
   state.phase==='error'?h(Text,{accessibilityLiveRegion:'polite',style:{color:colors.ink,lineHeight:23}},state.usage?'Usage could not be refreshed. Showing the last checked totals; check again before relying on them.':'Packet usage could not be checked. Try again.'):null,
   text('Reservations include packets still being prepared. Totals can change in another session. Each generation checks current access and capacity.'),
   h(Pressable,{accessibilityRole:'button',accessibilityLabel:loading?'Checking packet allowance':state.usage?'Refresh packet allowance':'Check packet allowance',disabled:loading,accessibilityState:{disabled:loading,busy:loading},onPress:load,style:{padding:14,minHeight:48,borderWidth:1,borderColor:colors.line,borderRadius:8,opacity:loading?0.6:1}},text(loading?'Checking…':state.usage?'Refresh packet allowance':'Check packet allowance')));
 };
}
