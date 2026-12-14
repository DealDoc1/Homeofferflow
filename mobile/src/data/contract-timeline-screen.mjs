import {chronologicalContractDates} from './contract-timeline-dates.mjs';
export function createContractTimelineScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,BackHandler,Alert,DateInput,colors}){
 const h=React.createElement,{useState,useRef,useEffect}=React;
 const styles={page:{flex:1,backgroundColor:colors.paper},body:{padding:20,gap:14},title:{fontSize:24,fontWeight:'700',color:colors.ink},text:{fontSize:15,lineHeight:22,color:colors.ink},hint:{fontSize:13,lineHeight:20,color:colors.muted},input:{color:colors.ink,backgroundColor:colors.card,borderColor:colors.line,borderWidth:1,borderRadius:10,padding:12,minHeight:48},button:{padding:14,minHeight:48,borderRadius:10,borderColor:colors.accent,borderWidth:1,marginVertical:6},buttonText:{color:colors.ink,fontWeight:'700',fontSize:15}};
 return function ContractTimelineScreen({model,onClose,closeRequestRef}){
  const [view,setView]=useState(()=>({model,state:model.getSnapshot()})),ref=useRef(null);
  if(!ref.current||ref.current.model!==model){if(ref.current)ref.current.active=false;ref.current={model,active:true,prompt:false};}
  const token=ref.current,current=()=>token.active&&ref.current===token&&model.isCurrent(),state=view.model===model?view.state:model.getSnapshot();
  const busy=Boolean(state.checking||state.calendarBusy)||['loading','saving'].includes(state.phase),editable=!busy&&['editing','saved'].includes(state.phase)&&state.saved?.canEdit;
  const close=()=>{if(!current()||busy||token.prompt)return;const finish=()=>{if(!current())return;model.dispose();onClose();};if(!state.dirty)return finish();token.prompt=true;Alert.alert('Leave the contract timeline?','Your unsaved entries will be discarded. Reopen the timeline to check any unconfirmed save.',[{text:'Keep reviewing',style:'cancel',onPress:()=>{token.prompt=false;}},{text:'Leave timeline',style:'destructive',onPress:()=>{token.prompt=false;finish();}}],{cancelable:false});};
  useEffect(()=>{token.active=true;const stop=model.subscribe(next=>{if(current())setView({model,state:next});});void model.load();return()=>{token.active=false;stop();Promise.resolve().then(()=>{if(!token.active)model.dispose();});};},[model]);
  useEffect(()=>{if(closeRequestRef)closeRequestRef.current=close;const listener=BackHandler?.addEventListener('hardwareBackPress',()=>{close();return true;});return()=>{listener?.remove();if(closeRequestRef?.current===close)closeRequestRef.current=null;};},[model,state.phase,state.dirty]);
  if(!current())return null;
  const text=(value,hint=false)=>h(Text,{style:hint?styles.hint:styles.text},value);
  const button=(label,action,disabled=false,primary=false)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,disabled,accessibilityState:{disabled,busy},onPress:()=>{if(current()&&!disabled&&!token.prompt)return action();},style:[styles.button,primary&&{backgroundColor:colors.accent},disabled&&{opacity:0.5}]},h(Text,{style:[styles.buttonText,primary&&{color:colors.accentText}]},label));
  const showDates=value=>value?h(View,{style:{gap:6}},text('In date order. Dates with the same day are listed separately.',true),...chronologicalContractDates(value).map(row=>h(Text,{key:row.key,style:styles.text},row.label+': '+row.date+(row.key==='option'?' — review the 5:00 p.m. property-local deadline in the contract.':'')))):text('No confirmed contract dates saved.',true);
  const changeMilestone=(index,key,value)=>{const rows=state.draft.milestones.map((row,i)=>i===index?{...row,[key]:value}:row);model.change('milestones',rows);};
  return h(SafeAreaView,{style:styles.page},h(ScrollView,{contentContainerStyle:styles.body,keyboardShouldPersistTaps:'handled'},
   h(Text,{accessibilityRole:'header',style:styles.title},'Contract timeline'),button('Back to offer',close,busy),text(state.saved?.address||'Saved offer'),
   text('Enter dates only after you confirm an accepted, fully signed contract. Buyer signatures alone do not establish acceptance. These are reminders; verify deadlines against the contract and written amendments.',true),
   state.saved?h(View,null,text('Saved dates'),showDates(state.saved.tracking)):null,
   state.calendarSupported&&state.saved?.tracking&&['editing','saved','readonly'].includes(state.phase)?h(View,null,text('Uses the last saved dates. Save changes before sharing an updated calendar. Review reminders in your chosen calendar app.',true),button(state.calendarBusy?'Opening calendar sharing…':'Share saved calendar',()=>model.shareCalendar(),busy),state.calendarMessage?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.calendarMessage):null):null,
   state.calendarMessage&&!['editing','saved','readonly'].includes(state.phase)?text(state.calendarMessage):null,
   state.phase==='readonly'?text(state.saved.reason==='inactive_offer'?'Contract dates can be edited after an active offer packet is prepared.':'This saved timeline needs review before it can be edited in this app version. Saved dates are unchanged.',true):null,
   state.latest?h(View,null,text('Latest saved dates'),showDates(state.latest.tracking),button('Replace my entries with latest saved dates',()=>model.useLatest(),busy)):null,
   ['editing','saved','saving','uncertain','review_latest'].includes(state.phase)?h(View,{style:{gap:12}},
    text(state.latest?'Your retained entries':'Confirmed dates'),
    h(DateInput,{label:'Effective date from signed contract',value:state.draft.effectiveDate,contextKey:token,disabled:!editable,onChange:value=>model.change('effectiveDate',value)}),
    h(DateInput,{label:'Target closing date',value:state.draft.closingDate,contextKey:token,disabled:!editable,onChange:value=>model.change('closingDate',value)}),
    text('Any option-period reminder is calculated from the saved offer after you save. Review it against the contract. Enter additional dates manually.',true),
    ...state.draft.milestones.map((row,index)=>h(View,{key:index,style:{gap:6}},h(TextInput,{accessibilityLabel:'Confirmed date '+(index+1)+' name',value:row.label,maxLength:80,editable,placeholder:'Date name from contract',placeholderTextColor:colors.muted,onChangeText:value=>changeMilestone(index,'label',value),style:styles.input}),h(DateInput,{label:'Confirmed date '+(index+1),value:row.date,contextKey:token,disabled:!editable,onChange:value=>changeMilestone(index,'date',value)}),button('Remove confirmed date '+(index+1),()=>model.change('milestones',state.draft.milestones.filter((_,i)=>i!==index)),!editable))),
    button('Add a confirmed date',()=>model.change('milestones',[...state.draft.milestones,{label:'',date:''}]),!editable||state.draft.milestones.length>=12),
    h(Pressable,{accessibilityRole:'checkbox',accessibilityLabel:'I confirm this offer was accepted and these dates are from the fully signed contract',accessibilityState:{checked:state.confirmed,disabled:!editable},disabled:!editable,onPress:()=>{if(current()&&!token.prompt)model.confirm(!state.confirmed);},style:styles.button},text((state.confirmed?'☑ ':'☐ ')+'I confirm this offer was accepted and these dates are from the fully signed contract.')),
    button(state.phase==='saving'?'Saving confirmed dates…':'Save contract timeline',()=>model.save(),!editable||state.phase!=='editing'||!state.confirmed,true)):null,
   state.message?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.message):null,
   ['uncertain','review_latest'].includes(state.phase)?button('Check saved dates',()=>model.check(),busy):null,
   ['idle','error','readonly'].includes(state.phase)?button('Reload contract timeline',()=>model.load(),busy):null));
 };
}
