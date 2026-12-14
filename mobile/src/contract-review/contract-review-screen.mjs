import {CONTRACT_TERM_FIELDS} from './contract-offer-terms.mjs';
export function createContractReviewScreen({React,SafeAreaView,ScrollView,View,Text,TextInput,DateInput,Pressable,ActivityIndicator,BackHandler,Alert,colors}) {
  const {createElement:h,useState,useEffect,useRef}=React;
  const styles={screen:{flex:1,backgroundColor:colors.paper},content:{padding:20,paddingBottom:48},text:{color:colors.ink,fontSize:16,lineHeight:25,marginBottom:12},muted:{color:colors.muted,fontSize:14,lineHeight:22,marginBottom:12},heading:{color:colors.ink,fontSize:24,fontWeight:'700',marginBottom:14},button:{padding:14,minHeight:48,borderWidth:1,borderColor:colors.line,borderRadius:8,marginBottom:12},primary:{backgroundColor:colors.accent},card:{padding:16,borderWidth:1,borderColor:colors.line,borderRadius:10,backgroundColor:colors.card,marginBottom:14}};
  return function ContractReviewScreen({model,onClose}) {
    const [view,setView]=useState(()=>({model,state:model.getSnapshot()}));const [showTerms,setShowTerms]=useState(false),[openChoice,setOpenChoice]=useState('');const context=useRef(null);
    if(!context.current||context.current.model!==model){if(context.current){context.current.active=false;context.current.prompt=null;}context.current={model,active:true,prompt:null};}
    const token=context.current,current=()=>token.active&&context.current===token&&model.isCurrent(),state=view.model===model?view.state:model.getSnapshot();
    const close=()=>{
      if(!current()||token.prompt)return;
      const finish=()=>{if(!current())return;token.active=false;token.prompt=null;model.dispose();onClose();};
      if(!state.fileName&&!state.busy)return finish();
      const prompt={};token.prompt=prompt;
      const settle=leave=>{if(!current()||token.prompt!==prompt)return;token.prompt=null;if(leave)finish();};
      Alert.alert('Close contract review?',state.maxPdfBytes===20*1024*1024?'Findings are not saved in your transaction. Any larger upload stays in temporary private storage until cleanup. An in-progress review may still use a review allowance.':'This PDF and these findings are not saved. An in-progress review may still use a review allowance.',[{text:'Keep open',style:'cancel',onPress:()=>settle(false)},{text:'Close review',style:'destructive',onPress:()=>settle(true)}],{cancelable:false});
    };
    useEffect(()=>{token.active=true;setShowTerms(false);setOpenChoice('');const off=model.subscribe(value=>{if(current())setView({model,state:value});});void model.load();return()=>{token.active=false;token.prompt=null;off();Promise.resolve().then(()=>{if(!token.active)model.dispose();});};},[model]);
    useEffect(()=>{const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});return()=>subscription.remove();},[model,state.busy,state.fileName]);
    if(!current())return null;
    const button=(label,action,{primary=false,disabled=state.busy}={})=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,accessibilityState:{disabled},disabled,onPress:()=>{if(current()&&!token.prompt&&!disabled)return action();},style:[styles.button,primary&&styles.primary,disabled&&{opacity:0.6}]},h(Text,{style:{...styles.text,marginBottom:0,color:primary?colors.accentText:colors.ink,fontWeight:'700'}},label));
    const review=state.review;
    const termPanel=review?.termReview?h(View,{style:styles.card},
      h(Text,{accessibilityRole:'header',style:styles.heading},'Verify PDF terms for Offer Strength'),
      h(Text,{style:styles.text},`Document: ${state.fileName}. Verify every value against the original and attachments. Fill missing terms only when you can verify them; never change contract terms to improve a score.`),
      button(showTerms?'Hide extracted terms':'Review and confirm extracted terms',()=>setShowTerms(!showTerms),{disabled:false}),
      showTerms?h(View,null,...CONTRACT_TERM_FIELDS.map(([key,label,type,choices])=>{
        const row=review.termReview.candidates.find(row=>row.key===key),value=state.terms[key]||'';
        const inputStyle={color:colors.ink,backgroundColor:colors.paper,borderColor:colors.line,borderWidth:1,borderRadius:8,padding:12,minHeight:48,fontSize:16,marginBottom:8};
        return h(View,{key,style:{marginBottom:18}},h(Text,{style:{...styles.text,fontWeight:'700'}},label),
          type==='choice'?h(View,null,button(`${label}: ${choices.find(c=>c[0]===value)?.[1]||'Verify and choose'}`,()=>setOpenChoice(openChoice===key?'':key),{disabled:false}),
            openChoice===key?h(View,{accessibilityRole:'radiogroup'},...choices.map(([option,text])=>h(Pressable,{key:option,accessibilityRole:'radio',accessibilityLabel:`${label}: ${text}`,accessibilityState:{checked:value===option},onPress:()=>{if(current()&&!token.prompt){model.setTerm(key,option);setOpenChoice('');}},style:[styles.button,value===option&&styles.primary]},h(Text,{style:{...styles.text,marginBottom:0,color:value===option?colors.accentText:colors.ink}},text)))):null)
          :type==='date'?h(DateInput,{label,value,contextKey:model,disabled:false,onChange:value=>{if(current()&&!token.prompt)model.setTerm(key,value);}})
          :h(TextInput,{accessibilityLabel:label,value,editable:true,maxLength:64,keyboardType:type==='integer'?'number-pad':'decimal-pad',style:inputStyle,onChangeText:value=>{if(current()&&!token.prompt)model.setTerm(key,value);}}),
          h(Text,{style:styles.muted},`${row.status==='observed'?'Extracted — verify against original':row.status==='needs_review'?'Unclear in PDF — verify and fill':'Not visible — verify before filling'}${row.page?` · PDF page ${row.page}`:''}`),
          row.page?button(`Open original PDF — verify page ${row.page} for ${label}`,()=>model.preview()):null);
      }),
      h(Text,{style:styles.muted},'The original PDF opens in the device viewer. Go to the cited page to verify the term.'),
      h(DateInput,{label:'Evaluate strength as of',value:state.asOf,contextKey:model,disabled:false,onChange:value=>{if(current()&&!token.prompt)model.setAsOf(value);}}),
      h(Text,{style:styles.muted},'For a historical contract, use the actual evaluation date before its closing date.'),
      h(Pressable,{accessibilityRole:'checkbox',accessibilityLabel:'I verified all terms against this PDF and its attachments.',accessibilityState:{checked:state.confirmed},onPress:()=>{if(current()&&!token.prompt)model.confirm(!state.confirmed);},style:[styles.button,state.confirmed&&styles.primary]},h(Text,{style:{...styles.text,marginBottom:0,color:state.confirmed?colors.accentText:colors.ink}},`${state.confirmed?'☑':'☐'} I verified all terms against this PDF and its attachments. Calculate a separate strength estimate; keep my saved offer unchanged.`)),
      h(Text,{style:styles.muted},'A terms-based estimate without a live market comparison. No additional AI generation is used to calculate it.'),
      button('Calculate uploaded contract strength',()=>model.score(),{primary:true,disabled:state.busy||!state.confirmed})):null,
      state.scoreError?h(Text,{accessibilityLiveRegion:'polite',style:{...styles.text,color:colors.red}},state.scoreError):null,
      state.strength?h(View,{accessibilityLabel:'Uploaded contract strength'},h(Text,{accessibilityRole:'header',style:styles.heading},'Uploaded contract strength'),
        h(Text,{style:styles.text},`Document: ${state.fileName} · Evaluated as of ${state.strength.asOf}`),
        h(Text,{accessibilityLabel:`Uploaded contract strength: ${state.strength.score} out of 100`,style:{...styles.heading,color:colors.accent,fontSize:36}},`${state.strength.score}/100`),
        h(Text,{style:styles.text},'Based on the PDF terms you verified. No live market comparison. Your saved offer and its score are unchanged.'),
        ...[['strengths','Strengths'],['risks','Risk points'],['suggestions','Questions to verify']].map(([key,title])=>state.strength[key].length?h(View,{key},h(Text,{style:{...styles.text,fontWeight:'700'}},title),...state.strength[key].map((item,i)=>h(Text,{key:i,style:styles.text},`• ${item}`))):null),
        h(Text,{style:styles.muted},'This estimate is not legal or broker advice, a valuation opinion, or a guarantee of acceptance.')):null):null;

    return h(SafeAreaView,{style:styles.screen,onAccessibilityEscape:close},h(ScrollView,{contentContainerStyle:styles.content},h(Text,{accessibilityRole:'header',style:styles.heading},'Review an uploaded contract'),button('Back to your workspace',close,{disabled:false}),
      h(Text,{style:styles.text},`Choose a Texas 1–4 Family Residential Contract (Resale), up to ${(state.maxPdfBytes||3145728)/(1024*1024)} MB and 100 pages. Findings help you review the original; they do not confirm compliance or replace professional judgment.`),
      h(Text,{style:styles.muted},'These document checks do not change your offer strength score or offer terms. This review sends your selected PDF to Google Gemini. HomeOfferFlow does not save this PDF or these findings in your transaction.'),
      state.maxPdfBytes===20*1024*1024?h(Text,{style:styles.muted},'Larger PDFs use temporary private storage for review and automatic cleanup.'):null,
      state.busy?h(ActivityIndicator,{color:colors.accent,accessibilityLabel:state.phase==='reviewing'?'Reviewing contract':'Loading contract review'}):null,
      state.error?h(Text,{accessibilityLiveRegion:'polite',style:{...styles.text,color:colors.red}},state.error):null,
      state.phase==='idle'?button('Check review availability',()=>model.load()):null,
      state.phase!=='idle'?button(state.fileName?'Choose another PDF':'Choose PDF',()=>model.choose()):null,
      state.fileName?h(Text,{style:styles.text},state.fileName):null,
      state.fileName?button('Open original PDF',()=>model.preview()):null,
      state.phase==='ready'&&state.fileName?h(View,null,h(Pressable,{accessibilityRole:'checkbox',accessibilityLabel:'I have permission to send this PDF to Google Gemini for this review.',accessibilityState:{checked:state.consent,disabled:state.busy},disabled:state.busy,onPress:()=>{if(current()&&!token.prompt)model.consent(!state.consent);},style:[styles.button,state.consent&&styles.primary]},h(Text,{style:{...styles.text,marginBottom:0,color:state.consent?colors.accentText:colors.ink}},`${state.consent?'☑':'☐'} I have permission to send this PDF to Google Gemini for this review.`)),button('Review with Gemini',()=>model.submit(),{primary:true,disabled:state.busy||!state.consent})):null,
      review?.form==='unsupported'?h(Text,{style:styles.text},'Choose a Texas 1–4 Family Residential Contract (Resale).'):null,
      review?.form==='unreadable'?h(Text,{style:styles.text},'The contract could not be read clearly. Try a clearer PDF.'):null,
      review?.form==='texas_resale'?h(View,null,h(Text,{accessibilityRole:'header',style:styles.heading},'Review findings'),h(Text,{style:styles.text},'Verify these findings against the original pages and attachments before acting.'),...review.checks.map(row=>h(View,{key:row.key,style:styles.card},h(Text,{accessibilityRole:'header',style:{...styles.text,fontWeight:'700'}},row.label),h(Text,{style:styles.text},`${{observed:'Observed',needs_review:'Verify this',not_visible:'Couldn’t verify'}[row.status]}${row.page?` · PDF page ${row.page}`:''}`),h(Text,{style:styles.text},row.note))),button('Open original PDF to verify findings',()=>model.preview())):null,termPanel));
  };
}
