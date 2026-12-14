import {listingAddressSelection} from './listing-address-selection.mjs';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function createListingInterviewScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,BackHandler,Alert,DateInput,AddressInput,colors}){
 if(!DateInput||!AddressInput||!Alert?.alert)throw TypeError('Native date/address inputs and leave confirmation are required.');
 const h=React.createElement,{useState,useRef,useEffect}=React;
 const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20},title:{fontSize:23,fontWeight:'700',color:colors.ink,marginBottom:14},text:{fontSize:16,lineHeight:24,color:colors.ink,marginBottom:10},hint:{fontSize:14,lineHeight:21,color:colors.muted,marginBottom:10},error:{fontSize:16,lineHeight:24,color:colors.red,marginBottom:12},field:{marginBottom:18},textarea:{minHeight:104,textAlignVertical:'top'},input:{minHeight:48,borderWidth:1,borderColor:colors.line,borderRadius:8,padding:12,fontSize:16,color:colors.ink,backgroundColor:colors.card},button:{minHeight:48,borderWidth:1,borderColor:colors.line,borderRadius:8,padding:14,marginTop:10,backgroundColor:colors.card},primary:{backgroundColor:colors.accent},selected:{borderColor:colors.accent,backgroundColor:colors.paleAccent},label:{fontSize:16,color:colors.ink},primaryLabel:{fontSize:16,fontWeight:'700',color:colors.accentText}};
 return function ListingInterviewScreen({model,userId,sourceId,sourceRevision,isCurrent,onPrepare,onRecover,onPrepared,onClose,addressLookup,editingSavedAgreement=false,savedActionLabel='Review saved listing'}){
  if(!uuid.test(sourceId||'')||typeof sourceRevision!=='string'||!sourceRevision||typeof isCurrent!=='function'||typeof onPrepare!=='function'||typeof onRecover!=='function'||typeof onClose!=='function')throw TypeError('An owned source and prepare/recovery adapters are required.');
  const owned=model?.userId===userId&&uuid.test(userId||''),ref=useRef(null),scroll=useRef(null);
  if(!ref.current||ref.current.model!==model||ref.current.userId!==userId||ref.current.sourceId!==sourceId||ref.current.revision!==sourceRevision){
   if(ref.current){ref.current.active=false;ref.current.prompt=null;}
   ref.current={model,userId,sourceId,revision:sourceRevision,active:true,closed:false,busy:false,prompt:null,saved:false,uncertain:false,selecting:new Set()};
  }
  const context=ref.current,current=()=>owned&&ref.current===context&&context.active&&!context.closed&&isCurrent();
  const [snapshot,setSnapshot]=useState(()=>({context,stepId:'0',errors:{},message:'',busy:false,uncertain:false,saved:null,selecting:false,expanded:{}}));
  const state=snapshot.context===context?snapshot:{context,stepId:'0',errors:{},message:'',busy:false,uncertain:false,saved:null,selecting:false,expanded:{}};
  const steps=current()?model.getSteps():[],step=steps.find(item=>item.id===state.stepId)||steps[0],index=steps.indexOf(step);context.stepId=step?.id;
  const update=patch=>{if(current())setSnapshot(old=>({... (old.context===context?old:{context,stepId:'0',errors:{},message:'',busy:false,uncertain:false,saved:null,selecting:false,expanded:{}}),...patch,context}));};
  const editing=()=>current()&&!context.busy&&!context.saved&&!context.uncertain&&!context.prompt;
  const close=()=>{
   if(!current()||context.busy||context.prompt||context.selecting.size)return;
   const finish=()=>{if(!current()||context.busy||context.selecting.size)return;context.closed=true;onClose();};
   if(context.saved||!context.uncertain&&!model.isDirty())return finish();
   const prompt={};context.prompt=prompt;
   const settle=discard=>{if(!current()||context.prompt!==prompt)return;context.prompt=null;if(discard)finish();};
   Alert.alert('Leave this listing?',context.uncertain?'The save is unconfirmed. Keep its recovery reference and check the existing saved agreement before preparing another listing.':'Unsaved entries will be discarded.',[
    {text:context.uncertain?'Stay here':'Keep editing',style:'cancel',onPress:()=>settle(false)},
    {text:'Leave listing',style:'destructive',onPress:()=>settle(true)}
   ],{cancelable:false});
  };
  const back=()=>{if(!current()||context.busy||context.prompt||context.selecting.size)return;if(context.saved||context.uncertain||index===0)close();else update({stepId:steps[index-1].id,errors:{},message:''});};
  useEffect(()=>{context.active=true;const handler=BackHandler?.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>{context.active=false;context.prompt=null;handler?.remove();};},[context,step?.id]);
  useEffect(()=>{scroll.current?.scrollTo?.({y:0,animated:false});},[context,step?.id]);
  const change=(field,value)=>{
   if(!editing()||context.stepId!==field.step||!model.getFields().some(item=>item.name===field.name))return;
   try{model.set(field.name,value);update({errors:{},message:''});}catch{update({message:'Choose an available answer.'});}
  };
  const expandedFor=(errors,targetStep=step.id)=>{const expanded={...state.expanded};for(const field of model.getSteps().find(item=>item.id===targetStep)?.fields||[])if(Object.hasOwn(errors,field.name))for(let depth=1;depth<=field.details.length;depth++)expanded[targetStep+':'+field.details.slice(0,depth).join(' / ')]=true;return expanded;};
  const next=()=>{
   if(!editing()||context.selecting.size)return;
   const errors=model.validate(step.id);if(Object.keys(errors).length)update({errors,expanded:expandedFor(errors),message:'Complete the highlighted entries.'});else update({stepId:steps[index+1].id,errors:{},message:''});
  };
  const confirmed=result=>{
   const row=result?.agreement;
   if(!uuid.test(row?.id||'')||row.userId!==userId||row.formCode!==model.formCode||row.sourceId!==sourceId||row.sourceRevision!==sourceRevision||typeof row.version!=='string'||!row.version||!['draft','failed','sent','signed','void'].includes(row.status))throw Error('Save not confirmed.');
   context.saved=true;context.uncertain=false;update({saved:result,uncertain:false,message:result.reviewSavedTerms?'Reopened the existing listing. Review its saved terms; your last changes were not confirmed.':'Your listing agreement is saved. Review its PDF and current signing status.'});
  };
  const prepare=async()=>{
   if(!editing()||context.selecting.size)return;
   const validation=model.validateAll();if(validation){update({...validation,expanded:expandedFor(validation.errors,validation.stepId),message:'Review the highlighted entries.'});return;}
   const payload=model.collect();context.busy=true;update({busy:true,message:'Preparing your listing agreement…',errors:{}});
   try{const result=await onPrepare(payload);if(current())confirmed(result);}
   catch{if(current()){context.uncertain=true;update({uncertain:true,message:'The save could not be confirmed. Check the existing saved agreement before trying again.'});}}
   finally{context.busy=false;update({busy:false});}
  };
  const recover=async()=>{
   if(!current()||context.busy||context.saved||context.prompt||context.selecting.size)return;
   context.busy=true;update({busy:true,message:'Checking the existing saved agreement…'});
   try{
    const result=await onRecover();if(!current())return;
    if(['none','not_found'].includes(result?.kind)){context.uncertain=false;update({uncertain:false,message:'No saved agreement was found for this request. Review your entries before trying again.'});}
    else confirmed(result);
   }catch{update({message:'Your saved agreement could not be checked. Keep this recovery reference and try again.'});}
   finally{context.busy=false;update({busy:false});}
  };
  const reviewSaved=async()=>{if(!current()||context.busy||!context.saved||typeof onPrepared!=='function')return;context.busy=true;update({busy:true});try{await onPrepared(state.saved);}catch{update({message:'The saved listing could not be opened. It remains saved; try again.'});}finally{context.busy=false;update({busy:false});}};
  const button=(label,action,{primary=false,displayLabel=label,style,disabled=state.busy,...props}={})=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,disabled,accessibilityState:{disabled,busy:state.busy},onPress:action,...props,style:[styles.button,primary&&styles.primary,style,disabled&&{opacity:0.5}]},h(Text,{style:primary?styles.primaryLabel:styles.label},displayLabel));
  const fieldView=field=>{
   const disabled=state.busy||state.uncertain||Boolean(state.saved);
   let input;
   if(field.type==='checkbox')input=h(View,null,...field.options.map(option=>{
    const selected=field.value.includes(option.value);
    return button(option.label,()=>{const latest=model.getFields().find(item=>item.name===field.name);if(!latest||!editing()||context.stepId!==field.step||latest.value.includes(option.value)!==selected)return;change(field,selected?latest.value.filter(value=>value!==option.value):[...latest.value,option.value]);},{key:option.value,accessibilityRole:'checkbox',accessibilityLabel:`${field.label}: ${option.label}`,accessibilityState:{checked:selected,disabled},disabled,style:[styles.button,selected&&styles.selected]});
   }));
   else if(field.options)input=h(View,{accessibilityRole:'radiogroup'},...field.options.filter(option=>option.value!=='').map(option=>button(option.label,()=>change(field,option.value),{key:option.value,accessibilityRole:'radio',accessibilityLabel:`${field.label}: ${option.label}`,accessibilityState:{checked:field.value===option.value,disabled},disabled,style:[styles.button,field.value===option.value&&styles.selected]})));
   else if(field.type==='date')input=h(DateInput,{label:field.label,value:field.value,disabled,required:field.required,contextKey:context,onChange:value=>change(field,value)});
   else if(['property_address','client_address','broker_notice_address'].includes(field.name)&&addressLookup)input=h(AddressInput,{fieldId:field.name,contextKey:context,value:field.value,lookup:addressLookup,disabled,onChangeText:value=>change(field,value),onSelecting:value=>{if(!current())return;if(value)context.selecting.add(field.name);else context.selecting.delete(field.name);update({selecting:context.selecting.size>0});},onSelectAddress:selection=>{
    if(!editing()||context.stepId!==field.step)return;
    try{const answers=listingAddressSelection(field.name,selection);for(const[name,value]of Object.entries(answers))model.set(name,value);update({errors:{},message:''});}catch{update({message:'The address could not be used. Enter it manually or choose another result.'});}
   },inputProps:{accessibilityLabel:field.label,maxLength:field.maxLength,style:styles.input,placeholderTextColor:colors.muted}});
   else input=h(TextInput,{accessibilityLabel:field.label,value:field.value,editable:!disabled,maxLength:field.maxLength||undefined,onChangeText:value=>change(field,value),multiline:field.type==='textarea',numberOfLines:field.type==='textarea'?3:1,keyboardType:field.type==='email'?'email-address':field.type==='tel'?'phone-pad':field.inputMode==='decimal'?'decimal-pad':'default',autoCapitalize:field.type==='email'?'none':'sentences',placeholderTextColor:colors.muted,style:[styles.input,field.type==='textarea'&&styles.textarea]});
   return h(View,{key:field.name,style:styles.field},h(Text,{style:styles.text},field.label),input,field.help?h(Text,{style:styles.hint},field.help):null,state.errors[field.name]?h(Text,{accessibilityRole:'alert',style:styles.error},state.errors[field.name]):null);
  };
  const groupedFields=(fields,depth=0,path=[])=>{
   const nodes=[],seen=new Set();
   for(const field of fields){
    const label=field.details[depth];
    if(!label){nodes.push(fieldView(field));continue;}
    if(seen.has(label))continue;seen.add(label);
    const members=fields.filter(item=>item.details[depth]===label),nextPath=[...path,label],key=step.id+':'+nextPath.join(' / '),expanded=state.expanded[key]??members.some(item=>item.required);
    nodes.push(h(View,{key},button(label,()=>{if(current()&&!context.busy&&!context.prompt)update({expanded:{...state.expanded,[key]:!expanded}});},{displayLabel:(expanded?'− ':'+ ')+label,accessibilityState:{expanded,disabled:state.busy}}),expanded?h(View,null,...groupedFields(members,depth+1,nextPath)):null));
   }
   return nodes;
  };
  if(!current())return null;
  const locked=state.busy||state.uncertain||state.selecting;
  return h(SafeAreaView,{style:styles.screen},h(ScrollView,{ref:scroll,contentContainerStyle:styles.content,keyboardShouldPersistTaps:'handled'},
   h(Text,{accessibilityRole:'header',style:styles.title},model.title),h(Text,{style:styles.hint},`${model.formCode} · Form revision: ${sourceRevision}`),
   state.saved?h(View,null,h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.message),typeof onPrepared==='function'?button(savedActionLabel,reviewSaved,{primary:true}):null):h(View,null,
    h(Text,{style:styles.hint},`Step ${index+1} of ${steps.length}`),h(Text,{accessibilityRole:'header',style:styles.title},step.title),...step.notes.map((note,i)=>h(Text,{key:i,style:styles.hint},note.text)),
    index===steps.length-1?h(View,null,h(Text,{style:styles.text},'Review these entries. Preparing saves a draft; review the completed PDF before requesting signatures.'),...model.getSteps().filter(group=>group.id!==step.id).map(group=>h(View,{key:group.id},h(Text,{accessibilityRole:'header',style:styles.title},group.title),...group.fields.filter(field=>field.required||(field.type==='checkbox'?field.value.length>0:field.value.trim()!=='')).map(field=>h(View,{key:field.name,style:styles.field},h(Text,{style:styles.hint},field.label),h(Text,{style:styles.text},field.type==='checkbox'?field.options.filter(option=>field.value.includes(option.value)).map(option=>option.label).join(' · ')||'Not selected':field.options?field.options.find(option=>option.value===field.value)?.label||'Not selected':field.value||'Not entered'))))),h(Text,{accessibilityRole:'header',style:styles.title},'Related documents requested'),...model.getRequestedDocuments().map(doc=>h(Text,{key:doc.code,style:styles.text},doc.label)),model.getRequestedDocuments().length===0?h(Text,{style:styles.hint},'No related documents selected.'):null):null,
    ...groupedFields(step.fields),state.errors._form?h(Text,{accessibilityRole:'alert',style:styles.error},state.errors._form):null,state.message?h(Text,{accessibilityLiveRegion:'polite',style:styles.text},state.message):null,
    state.selecting?h(Text,{accessibilityLiveRegion:'polite',style:styles.hint},'Loading the selected address…'):null,
    index<steps.length-1?button('Continue',next,{primary:true,disabled:locked,accessibilityState:{disabled:locked}}):button(editingSavedAgreement?'Save changes':'Prepare agreement',prepare,{primary:true,disabled:locked,accessibilityState:{disabled:locked}}),
    state.uncertain?button('Check saved agreement',recover):null),
   button(state.saved||state.uncertain||index===0?'Back to your workspace':'Back',back,{disabled:state.busy||state.selecting,accessibilityState:{disabled:state.busy||state.selecting}})));
 };
}
