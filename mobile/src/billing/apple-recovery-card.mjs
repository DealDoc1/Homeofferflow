import {createAppleRecovery} from './apple-recovery.mjs';
export function createAppleRecoveryCard({React,View,Text,Pressable,colors}){
 const {createElement:h,useState,useRef,useEffect}=React;
 return function AppleRecoveryCard({onLoadOptions,onRecover,onRecoverPending,disabled=false}){
  const ref=useRef(null),[view,setView]=useState(null);
  const disabledRef=useRef(disabled);disabledRef.current=disabled;
  if(!ref.current||ref.current.onLoadOptions!==onLoadOptions||ref.current.onRecover!==onRecover||ref.current.onRecoverPending!==onRecoverPending){
   if(ref.current){ref.current.active=false;ref.current.model.dispose();}
   const owner={onLoadOptions,onRecover,onRecoverPending,active:true,model:null};
   owner.model=createAppleRecovery({loadOptions:onLoadOptions,recover:onRecover,recoverPending:onRecoverPending,isCurrent:()=>owner.active&&ref.current===owner});ref.current=owner;
  }
  const token=ref.current,model=token.model,state=view?.model===model?view.state:model.getSnapshot();
  const current=()=>token.active&&ref.current===token&&model.isCurrent();
  useEffect(()=>{token.active=true;const stop=model.subscribe(next=>{if(current())setView({model,state:next});});
   return()=>{token.active=false;stop();Promise.resolve().then(()=>{if(!token.active)model.dispose();});};},[model]);
  const busy=state.busy,blocked=disabled||busy;
  return h(View,{style:{marginTop:18}},
   h(Text,{accessibilityRole:'header',style:{fontSize:18,fontWeight:'700',color:colors.ink,marginBottom:8}},'Saved Apple subscription'),
   h(Text,{style:{color:colors.muted,fontSize:15,lineHeight:23,marginBottom:8}},'Check a saved Apple subscription or recover an interrupted purchase. This does not start a purchase.'),
   state.message?h(Text,{accessibilityLiveRegion:'polite',style:{color:colors.ink,fontSize:15,lineHeight:23,marginBottom:8}},state.message):null,
   h(Pressable,{accessibilityRole:'button',accessibilityLabel:busy&&!state.pendingBusy?'Checking saved subscription':'Check saved Apple subscription',
    accessibilityState:{disabled:blocked,busy:busy&&!state.pendingBusy},disabled:blocked,onPress:()=>{if(current()&&!blocked&&!disabledRef.current)return model.check();},
    style:{padding:14,minHeight:48,borderWidth:1,borderColor:colors.line,borderRadius:8,marginVertical:6,opacity:blocked?0.6:1}},
    h(Text,{style:{color:colors.ink,fontSize:15,lineHeight:23}},busy&&!state.pendingBusy?'Checking saved subscription…':'Check saved Apple subscription')),
   state.pendingAvailable?h(Pressable,{accessibilityRole:'button',accessibilityLabel:state.pendingBusy?(state.queueAvailable?'Checking unfinished Apple receipts':'Recovering interrupted Apple purchase'):(state.queueAvailable?'Check unfinished Apple receipts':'Recover interrupted Apple purchase'),
    accessibilityHint:'Verifies an existing App Store transaction and refreshes this account. Does not start another purchase.',
    accessibilityState:{disabled:blocked,busy:state.pendingBusy},disabled:blocked,onPress:()=>{if(current()&&!blocked&&!disabledRef.current)return model.checkPending();},
    style:{padding:14,minHeight:48,borderWidth:1,borderColor:colors.line,borderRadius:8,marginVertical:6,opacity:blocked?0.6:1}},
    h(Text,{style:{color:colors.ink,fontSize:15,lineHeight:23}},state.pendingBusy?(state.queueAvailable?'Checking unfinished receipts…':'Recovering interrupted purchase…'):(state.queueAvailable?'Check unfinished Apple receipts':'Recover interrupted Apple purchase'))):null);
 };
}
