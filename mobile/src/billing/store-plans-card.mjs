export function createStorePlansCard({React,View,Text,Pressable,colors,storeLabel,restartCode,describePhase,describeCommitment}){
 const {createElement:h,useRef,useState,useEffect}=React;
 return function StorePlansCard({onLoad,disabled=false}){
  const ref=useRef(null),[view,setView]=useState(null);
  if(!ref.current||ref.current.onLoad!==onLoad||ref.current.disabled!==disabled){
   if(ref.current)ref.current.active=false;
   ref.current={onLoad,disabled,active:true,busy:false,state:{busy:false,message:'',plans:[]}};
  }
  const owner=ref.current,current=()=>owner.active&&ref.current===owner&&!owner.disabled;
  const state=view?.owner===owner?view.state:owner.state;
  useEffect(()=>{owner.active=true;return()=>{owner.active=false;};},[owner]);
  const emit=patch=>{if(current()){owner.state={...owner.state,...patch};setView({owner,state:owner.state});}};
  const load=async()=>{
   if(!current()||owner.busy)return;owner.busy=true;emit({busy:true,message:'',plans:[]});
   try{const result=await onLoad({isCurrent:current});if(!current())return;
    const messages={has_access:'Your current access is active. No new plan is needed.',
     billing_recovery_required:'Check your saved subscription before reviewing another plan.',
     checkout_pending:'A purchase is still being checked. Recover your saved subscription before trying again.',
     unavailable:`${storeLabel} plans are not available yet.`};
    if(result?.state==='ready'&&Array.isArray(result.plans)&&result.plans.length===2)emit({plans:result.plans,message:`Prices supplied by ${storeLabel}. Reviewing plans does not start a purchase.`});
    else emit({message:messages[result?.state]||messages.unavailable});
   }catch(error){if(current())emit({message:error?.code===restartCode?`Close and reopen the app before checking ${storeLabel} plans again.`:`${storeLabel} plan prices could not be confirmed. Try again later.`});}
   finally{owner.busy=false;emit({busy:false});}
  };
  return h(View,{style:{marginTop:18}},
   h(Text,{accessibilityRole:'header',style:{fontSize:18,fontWeight:'700',color:colors.ink,marginBottom:8}},`${storeLabel} plans`),
   h(Text,{style:{fontSize:15,lineHeight:23,color:colors.muted,marginBottom:8}},'Review available plan prices and renewal periods inside HomeOfferFlow.'),
   state.message?h(Text,{accessibilityLiveRegion:'polite',style:{fontSize:15,lineHeight:23,color:colors.ink,marginBottom:8}},state.message):null,
   ...state.plans.map(plan=>h(View,{key:plan.billing,style:{borderColor:colors.line,borderWidth:1,borderRadius:8,padding:14,marginBottom:12}},
    h(Text,{style:{fontSize:17,fontWeight:'700',color:colors.ink,marginBottom:8}},plan.billing==='monthly'?'Monthly plan':'Annual plan'),
    ...plan.offers.map((offer,index)=>h(View,{key:index,style:{marginBottom:8}},
     plan.offers.length>1?h(Text,{style:{color:colors.muted,fontSize:15,lineHeight:23}},`Available offer ${index+1}`):null,
     ...offer.phases.map((phase,i)=>h(Text,{key:i,style:{color:colors.ink,fontSize:15,lineHeight:23}},describePhase(phase))),
     offer.commitment&&describeCommitment?h(Text,{style:{color:colors.ink,fontSize:15,lineHeight:23}},describeCommitment(offer.commitment)):null,
     offer.note?h(Text,{style:{color:colors.muted,fontSize:15,lineHeight:23}},offer.note):null)))),
   h(Pressable,{accessibilityRole:'button',accessibilityLabel:state.busy?`Checking ${storeLabel} plans`:`Review ${storeLabel} plans`,
    accessibilityState:{disabled:disabled||state.busy,busy:state.busy},disabled:disabled||state.busy,onPress:load,
    style:{padding:14,minHeight:48,borderColor:colors.line,borderWidth:1,borderRadius:8,opacity:disabled||state.busy?0.6:1}},
    h(Text,{style:{color:colors.ink,fontSize:15,lineHeight:23}},state.busy?'Checking plans…':`Review ${storeLabel} plans`)));
 };
}
