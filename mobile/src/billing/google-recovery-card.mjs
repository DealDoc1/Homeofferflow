import {createGoogleRecovery} from './google-recovery.mjs';
export function createGoogleRecoveryCard({React,View,Text,Pressable,colors}){
 const {createElement:h,useState,useRef,useEffect}=React;
 return function GoogleRecoveryCard({onLoadOptions,onRecover,disabled=false}){
  const ref=useRef(null),[view,setView]=useState(null);
  const disabledRef=useRef(disabled);disabledRef.current=disabled;
  if(!ref.current||ref.current.onLoadOptions!==onLoadOptions||ref.current.onRecover!==onRecover||ref.current.disabled!==disabled){
   if(ref.current){ref.current.active=false;ref.current.model.dispose();}
   const owner={onLoadOptions,onRecover,disabled,active:true,model:null};
   owner.model=createGoogleRecovery({loadOptions:onLoadOptions,recover:onRecover,isCurrent:()=>owner.active&&ref.current===owner&&!disabledRef.current});ref.current=owner;
  }
  const token=ref.current,model=token.model,state=view?.model===model?view.state:model.getSnapshot();
  const current=()=>token.active&&ref.current===token&&model.isCurrent();
  useEffect(()=>{token.active=true;const stop=model.subscribe(next=>{if(current())setView({model,state:next});});
   return()=>{token.active=false;stop();Promise.resolve().then(()=>{if(!token.active)model.dispose();});};},[model]);
  const busy=state.busy,blocked=disabled||busy;
  return h(View,{style:{marginTop:18}},
   h(Text,{accessibilityRole:'header',style:{fontSize:18,fontWeight:'700',color:colors.ink,marginBottom:8}},'Saved Google Play subscription'),
   h(Text,{style:{color:colors.muted,fontSize:15,lineHeight:23,marginBottom:8}},'Check a subscription already linked to this HomeOfferFlow account. This does not start a purchase.'),
   state.message?h(Text,{accessibilityLiveRegion:'polite',style:{color:colors.ink,fontSize:15,lineHeight:23,marginBottom:8}},state.message):null,
   h(Pressable,{accessibilityRole:'button',accessibilityLabel:busy?'Checking saved subscription':'Check saved Google Play subscription',
    accessibilityState:{disabled:blocked,busy},disabled:blocked,onPress:()=>{if(current()&&!blocked&&!disabledRef.current)return model.check();},
    style:{padding:14,minHeight:48,borderWidth:1,borderColor:colors.line,borderRadius:8,marginVertical:6,opacity:blocked?0.6:1}},
    h(Text,{style:{color:colors.ink,fontSize:15,lineHeight:23}},busy?'Checking saved subscription…':'Check saved Google Play subscription')));
 };
}
