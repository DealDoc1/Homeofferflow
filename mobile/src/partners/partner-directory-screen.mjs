import {PARTNER_LABELS} from './completion-partner.mjs';
import {filterPartnerDirectory} from './partner-directory.mjs';
export function createPartnerDirectoryScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,Image,ActivityIndicator,BackHandler,colors,loadDirectory,openContact}){
 const h=React.createElement,{useState,useRef,useEffect}=React;
 const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20},title:{fontSize:22,fontWeight:'700',color:colors.ink,marginBottom:12},text:{fontSize:16,lineHeight:24,color:colors.ink,marginBottom:10},muted:{fontSize:14,lineHeight:21,color:colors.muted,marginBottom:10},badge:{fontSize:14,color:colors.gold,marginBottom:10},input:{minHeight:48,color:colors.ink,backgroundColor:colors.card,borderWidth:1,borderColor:colors.line,borderRadius:8,padding:12,marginVertical:10,fontSize:16},button:{minHeight:48,padding:12,borderWidth:1,borderColor:colors.line,borderRadius:8,marginVertical:6,justifyContent:'center'},label:{fontSize:16,color:colors.ink,fontWeight:'600'},selected:{backgroundColor:colors.paleAccent},card:{padding:16,marginVertical:10,borderWidth:1,borderColor:colors.line,borderRadius:12,backgroundColor:colors.card},logo:{width:160,height:60,marginBottom:12},portrait:{width:64,height:64,borderRadius:32,marginBottom:12}};
 return function PartnerDirectoryScreen({contextKey,isCurrent=()=>true,onBack}){
  const ref=useRef(null);
  if(ref.current?.key!==contextKey){if(ref.current){ref.current.active=false;ref.current.controller?.abort();}ref.current={key:contextKey,active:true,started:false,busy:false,closed:false};}
  const token=ref.current,current=()=>ref.current===token&&token.active&&!token.closed&&isCurrent();
  const [snapshot,setSnapshot]=useState({key:contextKey,rows:[],loaded:false,loading:true,busy:false,message:'',hidden:[]});
  const [query,setQuery]=useState(''),[category,setCategory]=useState('');
  const state=snapshot.key===contextKey?snapshot:{key:contextKey,rows:[],loaded:false,loading:true,busy:false,message:'',hidden:[]};
  const update=patch=>{if(current())setSnapshot(old=>({... (old.key===contextKey?old:state),...patch,key:contextKey}));};
  const load=async()=>{
   if(!current()||token.busy)return;token.busy=true;token.started=true;
   const controller=new AbortController();token.controller=controller;update({loading:true,busy:true,message:''});
   try{const rows=await loadDirectory({signal:controller.signal});if(current())update({rows,loaded:true,hidden:[]});}
   catch{update({message:'Couldn’t refresh provider information. Any profiles shown may be out of date. Try again.'});}
   finally{token.busy=false;if(token.controller===controller)token.controller=null;update({loading:false,busy:false});}
  };
  const back=()=>{if(!current())return;token.closed=true;token.active=false;token.controller?.abort();onBack();};
  useEffect(()=>{token.active=true;if(!token.started)void load();return()=>{token.active=false;Promise.resolve().then(()=>{if(!token.active)token.controller?.abort();});};},[contextKey]);
  useEffect(()=>{const listener=BackHandler?.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>listener?.remove();},[contextKey,onBack]);
  const contact=async(row,kind)=>{
   if(!current()||token.busy)return;token.busy=true;update({busy:true,message:''});
   try{await openContact(row,kind);}catch{update({message:'The contact action could not be opened. Please try again.'});}
   finally{token.busy=false;update({busy:false});}
  };
  if(!current())return null;
  const button=(label,action,{disabled=false,hint,selected}={})=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityHint:hint,accessibilityState:{disabled,selected},disabled,onPress:()=>{if(current()&&!disabled)return action();},style:[styles.button,selected&&styles.selected]},h(Text,{style:styles.label},label));
  const rows=filterPartnerDirectory(state.rows,query,category);
  const image=(row,kind,uri,label)=>uri&&!state.hidden.includes(row.id+kind)?h(Image,{source:{uri},accessible:true,accessibilityLabel:label,resizeMode:'contain',style:kind==='logo'?styles.logo:styles.portrait,onError:()=>{if(current())setSnapshot(old=>({...old,hidden:[...new Set([...old.hidden,row.id+kind])]}));}}):null;
  return h(SafeAreaView,{style:styles.screen},h(ScrollView,{contentContainerStyle:styles.content,keyboardShouldPersistTaps:'handled'},
   h(Text,{accessibilityRole:'header',style:styles.title},'Find a provider'),
   button('Back to your workspace',back),
   h(Text,{style:styles.text},'Browse HomeOfferFlow’s public partner directory. You may choose any qualified provider independently. Confirm qualifications, availability, pricing and terms directly.'),
   h(TextInput,{accessibilityLabel:'Search providers by name, service or market',placeholder:'Name, service or market',placeholderTextColor:colors.muted,value:query,maxLength:200,autoCapitalize:'none',autoCorrect:false,style:styles.input,onChangeText:value=>{if(current())setQuery(value);}}),
   h(ScrollView,{horizontal:true,showsHorizontalScrollIndicator:false,keyboardShouldPersistTaps:'handled'},button('All services',()=>setCategory(''),{selected:category===''}),...Object.entries(PARTNER_LABELS).map(([key,label])=>h(View,{key},button(label,()=>setCategory(key),{selected:category===key})))),
   (query||category)?button('Clear provider filters',()=>{setQuery('');setCategory('');}):null,
   state.loading?h(ActivityIndicator,{color:colors.accent,accessibilityLabel:'Loading provider directory'}):null,
   state.message?h(Text,{accessibilityRole:'alert',style:styles.text},state.message):null,
   state.loaded?h(Text,{accessibilityLiveRegion:'polite',style:styles.muted},`${rows.length} of ${state.rows.length} providers shown.`):null,
   !state.loaded&&!state.loading?h(Text,{style:styles.text},'Provider information is unavailable right now.'):null,
   state.loaded&&!rows.length?h(Text,{style:styles.text},state.rows.length?'No providers match these filters. Clear filters or try another service or market.':'No active provider profiles are available right now. You may choose any qualified provider independently.'):null,
   ...rows.map(row=>h(View,{key:row.id,style:styles.card},image(row,'headshot',row.headshot,row.contact||'Company representative'),image(row,'logo',row.logo,`${row.name} logo`),
    h(Text,{accessibilityRole:'header',style:styles.title},row.name),h(Text,{style:styles.muted},[row.category,row.market].filter(Boolean).join(' · ')),h(Text,{style:styles.badge},`Sponsored · ${row.placement}`),
    row.description?h(Text,{style:styles.text},row.description):null,row.contact?h(Text,{selectable:true,style:styles.text},row.contact):null,
    row.website?button(`${row.websiteLabel} — ${row.name}`,()=>contact(row,'website'),{disabled:state.busy,hint:'Opens the provider website in your browser. No client or transaction details are shared.'}):null,
    row.phone?button(`Call ${row.contact||row.name}`,()=>contact(row,'phone'),{disabled:state.busy,hint:'Opens your phone app. No call is placed automatically.'}):null)),
   button(state.loading?'Loading providers…':'Refresh providers',load,{disabled:state.busy})));
 };
}
