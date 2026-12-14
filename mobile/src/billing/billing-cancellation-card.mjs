import {createBillingCancellation} from './billing-cancellation.mjs';
import {formatInvoiceDate} from './billing-history.mjs';
export function createBillingCancellationCard({React,View,Text,Pressable,colors}){
 const {createElement:h,useRef,useState,useEffect}=React;
 return function BillingCancellationCard({onLoad,onConfirm}){
  const ref=useRef(null),[view,setView]=useState(null);
  if(!ref.current||ref.current.onLoad!==onLoad||ref.current.onConfirm!==onConfirm){
   if(ref.current){ref.current.active=false;ref.current.model.dispose();}
   const owner={active:true,onLoad,onConfirm,model:null};owner.model=createBillingCancellation({load:onLoad,confirm:onConfirm,isCurrent:()=>owner.active&&ref.current===owner});ref.current=owner;
  }
  const token=ref.current,model=token.model,state=view?.model===model?view.state:model.getSnapshot();
  const current=()=>token.active&&ref.current===token&&model.isCurrent();
  useEffect(()=>{token.active=true;const stop=model.subscribe(next=>{if(current())setView({model,state:next});});return()=>{token.active=false;stop();Promise.resolve().then(()=>{if(!token.active)model.dispose();});};},[model]);
  const text=(value,live=false)=>h(Text,{accessibilityLiveRegion:live?'polite':undefined,style:{color:colors.ink,fontSize:15,lineHeight:23,marginBottom:8}},value);
  const button=(label,action,disabled=state.busy)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,disabled,accessibilityState:{disabled},onPress:()=>{if(current()&&!disabled)return action();},style:{minHeight:48,padding:14,borderColor:colors.line,borderWidth:1,borderRadius:8,marginVertical:6,opacity:disabled?0.6:1}},text(label));
  const review=state.review,receipt=review?.reviewReceipt;
  const canConfirm=Boolean(review?.state==='eligible'&&review?.mutationSupported&&receipt);
  return h(View,{style:{marginTop:18}},h(Text,{accessibilityRole:'header',style:{fontSize:18,fontWeight:'700',color:colors.ink,marginBottom:8}},'Subscription renewal'),
   state.error?text(state.error,true):null,
   !state.expanded?button('Review subscription renewal',()=>model.open()):h(View,null,
    review?.state==='unavailable'?text('In-app renewal management is not available yet.'):null,
    review?.state==='no_subscription'?text('No subscription was found for this account.'):null,
    review?.state==='ended'?text('This subscription has ended.'):null,
    review?.state==='scheduled'&&review.cancellationDate?text('Cancellation scheduled: '+formatInvoiceDate(review.cancellationDate)):null,
    review?.state==='not_eligible'?text('This subscription needs individual review. No cancellation request has been made here.'):null,
    review?.state==='eligible'&&review.periodEnd?text('Current period ends: '+formatInvoiceDate(review.periodEnd)):null,
    review?.state==='eligible'&&!review.mutationSupported?text('Cancellation is not available in this app version yet.'):null,
    canConfirm?h(View,null,
     text('Request cancellation at the end of this period. This does not request a refund or immediate cancellation. Any unpaid invoices or usage charges may still be due. Access follows your account status.'),
     h(Pressable,{accessibilityRole:'checkbox',accessibilityLabel:'I want to cancel at the end of this period',accessibilityState:{checked:state.accepted,disabled:state.busy},disabled:state.busy,onPress:()=>{if(current()&&!state.busy)model.accept(receipt,!state.accepted);},style:{padding:14,minHeight:48,borderWidth:1,borderColor:colors.line,borderRadius:8}},text((state.accepted?'☑ ':'☐ ')+'I want to cancel at the end of this period')),
     button('Confirm end-of-period cancellation',()=>model.submit(receipt),state.busy||!state.accepted)):null,
    state.message?text(state.message,true):null,
    button(state.busy?'Checking renewal…':'Check latest renewal status',()=>model.refresh()),
    button('Hide renewal details',()=>model.hide(),false)));
 };
}
