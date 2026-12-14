import {createBillingHistory,formatInvoiceAmount,formatInvoiceDate} from './billing-history.mjs';
export function createBillingHistoryCard({React,View,Text,Pressable,colors}){
 const {createElement:h,useState,useRef,useEffect}=React;
 return function BillingHistoryCard({onLoad,onOpenPdf,onClearPdf}){
  const ref=useRef(null),[view,setView]=useState(null);
  if(!ref.current||ref.current.onLoad!==onLoad||ref.current.onOpenPdf!==onOpenPdf||ref.current.onClearPdf!==onClearPdf){
   if(ref.current){ref.current.active=false;ref.current.model.dispose();}
   const owner={onLoad,onOpenPdf,onClearPdf,active:true,model:null};owner.model=createBillingHistory({load:onLoad,openPdf:onOpenPdf,clearPdf:onClearPdf,isCurrent:()=>owner.active&&ref.current===owner});ref.current=owner;
  }
  const token=ref.current,model=token.model,state=view?.model===model?view.state:model.getSnapshot();
  const current=()=>token.active&&ref.current===token&&model.isCurrent();
  useEffect(()=>{token.active=true;const stop=model.subscribe(next=>{if(current())setView({model,state:next});});return()=>{token.active=false;stop();Promise.resolve().then(()=>{if(!token.active)model.dispose();});};},[model]);
  const text=(value,muted=false)=>h(Text,{style:{color:muted?colors.muted:colors.ink,fontSize:15,lineHeight:23,marginBottom:8}},value);
  const button=(label,action,disabled=state.busy)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,disabled,accessibilityState:{disabled,busy:disabled&&state.busy},onPress:()=>{if(current()&&!disabled)return action();},style:{padding:14,minHeight:48,borderWidth:1,borderColor:colors.line,borderRadius:8,marginVertical:6,opacity:disabled?0.6:1}},text(label));
  return h(View,{style:{marginTop:18}},h(Text,{accessibilityRole:'header',style:{fontSize:18,fontWeight:'700',color:colors.ink,marginBottom:8}},'Paid invoice history'),
   state.error?h(Text,{accessibilityLiveRegion:'polite',style:{color:colors.ink,lineHeight:23,marginBottom:8}},state.error):null,
   !state.expanded?button('View paid invoice history',()=>model.open()):h(View,null,
    text('Invoices marked paid. Amounts do not reflect later refunds or credits. This history does not change your plan or access.',true),
    state.invoices.length?state.invoices.map(row=>h(View,{key:row.invoiceId,style:{padding:12,borderWidth:1,borderColor:colors.line,borderRadius:8,marginBottom:10}},
     text(row.number||'Paid invoice'),text(formatInvoiceAmount(row.amountPaid,row.currency)),text((row.paidAt?'Paid: '+formatInvoiceDate(row.paidAt):'Payment date unavailable')+' · Created: '+formatInvoiceDate(row.createdAt),true),
     row.pdfAvailable&&typeof onOpenPdf==='function'?h(View,null,...[['preview','Open invoice PDF'],['print','Print invoice PDF'],['share','Share invoice PDF']].map(([action,label])=>button(label+' — '+(row.number||formatInvoiceDate(row.createdAt)),()=>model.output(row.invoiceId,row.detailsHash,action)))):null)):state.loaded?text(state.hasBillingProfile?'No paid invoices were found.':'No billing profile was found for this account.'):null,
    state.documentMessage?h(Text,{accessibilityLiveRegion:'polite',style:{color:colors.ink,lineHeight:23,marginBottom:8}},state.documentMessage):null,
    button(state.busy?'Checking invoice history…':state.loaded?'Refresh invoice history':'Check invoice history',()=>model.refresh()),
    state.hasMore?button('Load older paid invoices',()=>model.older()):null,
    button('Hide invoice history',()=>model.hide(),false)));
 };
}
