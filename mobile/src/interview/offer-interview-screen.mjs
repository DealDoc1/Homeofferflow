import { createOfferInterviewModel } from './offer-interview-model.mjs';
import {WEB_ATTACHMENT_TYPES} from './web-offer-rules.generated.mjs';
import {createNativeAddressInput} from './address-input.mjs';
import { fullOfferSaveFeedback } from '../api/full-offer-drafts.mjs';

// Native hosts are injected once by the app, keeping this screen testable
// without importing a browser, web renderer or platform runtime in unit tests.
export function createOfferInterviewScreen({ React, SafeAreaView, View, Text, TextInput, Pressable, ScrollView, Alert, BackHandler, Keyboard, DateInput, colors }) {
  if (!DateInput) throw TypeError('A native calendar date input is required.');
  const { useState, useRef, useEffect }=React, h=React.createElement;
  const AddressInput=createNativeAddressInput({React,View,Text,TextInput,Pressable,colors});
  const styles={
    screen:{flex:1,backgroundColor:colors.paper},content:{padding:20,paddingBottom:40},
    header:{color:colors.ink,fontSize:25,fontWeight:'700',marginVertical:12},subtle:{color:colors.muted,fontSize:14,lineHeight:21},
    field:{backgroundColor:colors.card,borderWidth:1,borderColor:colors.line,borderRadius:12,padding:14,marginVertical:8},label:{color:colors.ink,fontSize:16,lineHeight:24,fontWeight:'600',marginBottom:8},
    input:{minHeight:48,color:colors.ink,backgroundColor:colors.paper,borderColor:colors.line,borderWidth:1,borderRadius:8,padding:12,fontSize:16},
    action:{minHeight:48,justifyContent:'center',padding:12,borderRadius:8,marginVertical:4,borderWidth:1,borderColor:colors.line},
    selected:{borderColor:colors.accent,backgroundColor:colors.paleAccent},button:{backgroundColor:colors.accent,borderColor:colors.accent},
    buttonText:{color:colors.accentText,fontWeight:'700',fontSize:16},actionText:{color:colors.ink,fontSize:16,lineHeight:24},
    error:{color:colors.red,lineHeight:22,marginVertical:8},invalid:{borderColor:colors.red},disabled:{opacity:0.5},recommendation:{color:colors.green,fontSize:13,lineHeight:19,marginTop:6}
  };
  // Mount one instance per account epoch and logical interview key. Hydrate
  // before mounting; never repurpose a dirty instance for a different offer.
  return function OfferInterviewScreen({ role='agent', initialAnswers={}, initialOfferData=null, profileDefaults=null, onClose, onSave, onReview, onChooseDocument, onPreviewAttachment, addressLookup }) {
    const modelRef=useRef(null);if(!modelRef.current)modelRef.current=createOfferInterviewModel({role,answers:initialAnswers,offerData:initialOfferData,profileDefaults});
    const model=modelRef.current, steps=model.steps.filter(step=>step.id!=='stepSuccess'&&step.id!=='step9');
    const [addressBusy,setAddressBusy]=useState(false),addressPending=useRef(new Set());
    const [index,setIndex]=useState(0),[,setVersion]=useState(0),[validation,setValidation]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(''),[openSelect,setOpenSelect]=useState(null),[openHelper,setOpenHelper]=useState(null);
    const dirty=useRef(false),alive=useRef(true),lock=useRef(false),exitPrompt=useRef(null),inputs=useRef({}),positions=useRef({}),scroll=useRef(null);
    const step=steps[index], isReview=step.id==='step8';
    const close=()=>{
      if(!alive.current||lock.current||exitPrompt.current)return;
      Keyboard.dismiss();
      if(!dirty.current){onClose();return;}
      const prompt={};exitPrompt.current=prompt;
      const settle=leave=>{
        if(exitPrompt.current!==prompt)return;
        exitPrompt.current=null;
        if(leave&&alive.current&&!lock.current)onClose();
      };
      Alert.alert('Leave this offer?','Unsaved changes will be lost.',[{text:'Keep editing',style:'cancel',onPress:()=>settle(false)},{text:'Leave',style:'destructive',onPress:()=>settle(true)}],{cancelable:true,onDismiss:()=>settle(false)});
    };
    useEffect(()=>{alive.current=true;return()=>{alive.current=false;exitPrompt.current=null;Promise.resolve().then(()=>{if(!alive.current)model.dispose();});};},[]);
    useEffect(()=>{const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});return()=>subscription.remove();},[onClose]);
    useEffect(()=>{if(validation?.firstField)inputs.current[validation.firstField]?.focus?.();},[index,validation]);
    const announce=result=>{
      setValidation(result);setMessage(result.message||'');
      if(result.firstField){scroll.current?.scrollTo?.({y:Math.max(0,(positions.current[result.firstField]||0)-20),animated:true});inputs.current[result.firstField]?.focus?.();}
    };
    const change=(key,value)=>{
      if(lock.current)return;
      try{model.setAnswer(key,value);dirty.current=true;setVersion(v=>v+1);setValidation(null);setMessage('');}
      catch{setMessage('This answer could not be updated. Check it and try again.');}
    };
    const payload=(forPacket=false)=>({answers:model.getAnswers(),data:model.collect(),...(forPacket?{uploadedDisclosureDocs:model.packetAttachments()}: {})});
    const checkAll=()=>{
      for(let i=0;i<steps.length;i++){const result=model.validateStep(steps[i].id);if(!result.valid){setIndex(i);announce(result);return false;}}
      return true;
    };
    const next=()=>{
      if(lock.current||addressPending.current.size)return;Keyboard.dismiss();
      const result=model.validateStep(step.id);if(!result.valid){announce(result);return;}
      if(steps[index+1]?.id==='step8'&&!checkAll())return;
      setIndex(Math.min(index+1,steps.length-1));setOpenSelect(null);setValidation(null);setMessage('');scroll.current?.scrollTo?.({y:0,animated:true});
    };
    const save=async()=>{
      if(lock.current||addressPending.current.size||typeof onSave!=='function')return;
      lock.current=true;setBusy('save');setMessage('');Keyboard.dismiss();
      try{const result=await onSave(payload());if(!alive.current)return;if(!result?.id)throw new Error('unconfirmed');dirty.current=false;setMessage('Draft saved.');}
      catch(error){if(alive.current)setMessage(fullOfferSaveFeedback(error));}
      finally{lock.current=false;if(alive.current)setBusy('');}
    };
    const review=async()=>{
      if(lock.current||addressPending.current.size||typeof onReview!=='function'||!checkAll())return;
      lock.current=true;setBusy('review');setMessage('');Keyboard.dismiss();
      try{await onReview(payload(true));}
      catch{if(alive.current)setMessage('The documents could not be opened. Your entries are still here; try again.');}
      finally{lock.current=false;if(alive.current)setBusy('');}
    };
    const chooseDocument=async field=>{
      if(lock.current||typeof onChooseDocument!=='function')return;
      lock.current=true;setBusy('document');setMessage('');
      try{const selected=await onChooseDocument(field);if(selected&&alive.current){if(!Array.isArray(selected))throw Error('Unconfirmed PDF selection');const added=model.addAttachments(selected,{lead:field.id==='leadDisclosureUpload'});if(added.added){dirty.current=true;setVersion(v=>v+1);setValidation(null);}}}
      catch(error){if(alive.current)setMessage(error?.customerSafe?error.message:'The PDFs could not be added. Choose the original files and try again.');}
      finally{lock.current=false;if(alive.current)setBusy('');}
    };
    const mutateAttachment=callback=>{if(lock.current)return;try{callback();dirty.current=true;setVersion(v=>v+1);setValidation(null);setMessage('');}catch{setMessage('This document could not be changed. Try again.');}};
    const previewAttachment=async doc=>{
      if(lock.current||typeof onPreviewAttachment!=='function')return;lock.current=true;setBusy('preview');setMessage('');
      try{await onPreviewAttachment({...doc,bytes:model.attachmentBytes(doc.id)});}catch{if(alive.current)setMessage('The PDF could not be opened. Your attachment is still here; try again.');}
      finally{lock.current=false;if(alive.current)setBusy('');}
    };
    const button=(key,label,onPress,{disabled=!!busy,selected=false,primary=false,accessibilityRole='button',extra={}}={})=>{
      const accessibilityState={disabled,...(accessibilityRole==='radio'||accessibilityRole==='checkbox'?{checked:selected}:{}),...(disabled&&busy?{busy:true}:{})};
      return h(Pressable,{key,accessibilityRole,accessibilityLabel:label,disabled,onPress,style:[styles.action,selected&&styles.selected,primary&&styles.button,disabled&&styles.disabled],...extra,accessibilityState:{...accessibilityState,...extra.accessibilityState}},h(Text,{style:primary?styles.buttonText:styles.actionText},label));
    };
    const groups=fields=>{
      const result=[],seen=new Set();
      for(const field of fields){const grouped=field.name&&(field.type==='radio'||field.type==='checkbox');const key=grouped?field.name:field.id;if(seen.has(key))continue;seen.add(key);result.push({key,field,options:grouped?fields.filter(f=>f.name===field.name):null});}
      return result;
    };
    const labelFor=field=>field.label||field.question||field.placeholder||(field.type==='file'?'PDF document':'Answer');
    const renderField=({key,field,options},readOnly=false)=>{
      const invalid=validation?.invalidFields?.includes(key), title=options?(field.question||'Select the applicable option'):labelFor(field);
      const caption=h(Text,{style:styles.label},title);
      let control;
      if(readOnly){
        const value=field.type==='file'?(key==='uploadedDisclosureDocs'?model.attachments().documents:model.attachments().documents.filter(doc=>doc.type==='lead_based_paint')).map(doc=>doc.name).join('; '):options?options.filter(o=>o.checked).map(labelFor).join('; '):field.type==='checkbox'?(field.checked?'Yes':'No'):field.value;
        control=h(Text,{style:styles.actionText},value||'Not provided');
      }else if(options){
        control=options.map(option=>button(key+':'+option.value,labelFor(option),()=>{
          if(field.type==='radio')change(key,option.value);
          else{const selected=options.filter(o=>o.checked).map(o=>o.value);change(key,option.checked?selected.filter(v=>v!==option.value):[...selected,option.value]);}
        },{selected:option.checked,accessibilityRole:field.type==='radio'?'radio':'checkbox'}));
      }else if(field.type==='checkbox'){
        control=button(key,field.checked?'Selected':'Not selected',()=>change(key,!field.checked),{selected:field.checked,accessibilityRole:'checkbox',extra:{accessibilityLabel:labelFor(field)}});
      }else if(field.tag==='select'){
        control=[button(key+':choose',field.options.find(o=>o.value===field.value)?.label||'Choose one…',()=>setOpenSelect(openSelect===key?null:key),{extra:{accessibilityLabel:labelFor(field)}}),...(openSelect===key?field.options.map(option=>button(key+':'+option.value,option.label,()=>{change(key,option.value);setOpenSelect(null);},{selected:field.value===option.value,accessibilityRole:'radio'})):[])];
      }else if(field.type==='file'){
        const uploads=model.attachments();
        control=[button(key,'Choose PDF',()=>chooseDocument(field),{disabled:!!busy||typeof onChooseDocument!=='function'})];
        if(key==='uploadedDisclosureDocs'){
          if(uploads.missingNames.length)control.push(h(Text,{key:'missing',style:styles.error},'Files needed: '+uploads.missingNames.join(', ')+'. Attach these PDFs again or remove them from this packet.'),button('remove-missing','Remove missing files',()=>mutateAttachment(()=>model.removeMissingAttachments())));
          for(const [position,doc]of uploads.documents.entries())control.push(h(View,{key:doc.id,style:styles.field},h(Text,{style:styles.label},`${position+1}. ${doc.name}`),h(Text,{style:styles.subtle},`${Math.ceil(doc.size/1024)} KB`),
            button(doc.id+':type',`Document type for ${doc.name}: ${WEB_ATTACHMENT_TYPES.find(([code])=>code===doc.type)?.[1]||'Choose type'}`,()=>setOpenSelect(openSelect===doc.id?null:doc.id)),
            ...(openSelect===doc.id?WEB_ATTACHMENT_TYPES.map(([code,label])=>button(doc.id+':'+code,label,()=>{mutateAttachment(()=>model.setAttachmentType(doc.id,code));setOpenSelect(null);},{selected:doc.type===code,accessibilityRole:'radio'})):[]),
            doc.type==='seller_disclosure'?h(Text,{style:styles.subtle},'Check the seller’s signing date and form edition in the PDF. Confirm older or unfamiliar forms with your brokerage.'):null,
            button(doc.id+':preview',`Open PDF: ${doc.name}`,()=>previewAttachment(doc),{disabled:!!busy||typeof onPreviewAttachment!=='function'}),
            button(doc.id+':up',`Move earlier: ${doc.name}`,()=>mutateAttachment(()=>model.moveAttachment(doc.id,-1)),{disabled:!!busy||position===0}),
            button(doc.id+':down',`Move later: ${doc.name}`,()=>mutateAttachment(()=>model.moveAttachment(doc.id,1)),{disabled:!!busy||position===uploads.documents.length-1}),
            button(doc.id+':remove',`Remove PDF: ${doc.name}`,()=>mutateAttachment(()=>model.removeAttachment(doc.id)))));
          if(!uploads.documents.length)control.push(h(Text,{key:'empty',style:styles.subtle},'No PDF attachments selected.'));
        }else control.push(h(Text,{key:'lead-status',style:styles.subtle},uploads.documents.filter(doc=>doc.type==='lead_based_paint').map(doc=>doc.name).join(', ')||'No completed lead disclosure selected.'));
      }else{
        const inputProps={ref:node=>{if(node)inputs.current[key]=node;else delete inputs.current[key];},accessibilityLabel:labelFor(field),accessibilityHint:invalid?'Check this answer before continuing.':undefined,'aria-invalid':!!invalid,value:String(field.value??''),onChangeText:value=>change(key,value),editable:!busy,multiline:field.tag==='textarea',placeholder:field.placeholder||(field.type==='date'?'YYYY-MM-DD':undefined),placeholderTextColor:colors.muted,keyboardType:field.type==='email'?'email-address':field.type==='tel'?'phone-pad':field.type==='number'?'decimal-pad':'default',autoCapitalize:field.type==='email'?'none':'sentences',autoCorrect:false,...(field.maxlength?{maxLength:Number(field.maxlength)}:{}),style:[styles.input,invalid&&styles.invalid]};
        const addressField=['propAddress','buyerMailAddr','escrowAddress','salePropertyAddr','sellerMailAddr'].includes(key);
        const locationAnswers=key==='propAddress'?model.getAnswers():null;
        control=field.type==='date'?h(DateInput,{label:labelFor(field),value:field.value,disabled:!!busy,contextKey:step.id+':'+key,onChange:value=>{if(alive.current&&!lock.current)change(key,value);}}):addressField&&addressLookup?h(AddressInput,{fieldId:key,value:String(field.value??''),onChangeText:value=>change(key,value),onSelectAddress:selection=>{if(lock.current||!alive.current)return;model.setAddressSelection(key,selection);dirty.current=true;setVersion(v=>v+1);setValidation(null);setMessage('');},onSelecting:pending=>{if(!alive.current)return;if(pending)addressPending.current.add(key);else addressPending.current.delete(key);setAddressBusy(addressPending.current.size>0);},lookup:addressLookup,disabled:!!busy,contextKey:key==='propAddress'?JSON.stringify(['propCity','propState','propZip','propCounty'].map(id=>locationAnswers[id])):'',inputProps}):h(TextInput,inputProps);
      }
      return h(View,{key,style:[styles.field,invalid&&styles.invalid],onLayout:event=>{positions.current[key]=event.nativeEvent.layout.y;}},caption,control,!readOnly&&field.recommendation?h(Text,{style:styles.recommendation},field.recommendation):null);
    };
    const renderGuidance=guide=>h(View,{key:guide.id,style:guide.kind==='notice'?styles.field:undefined},
      guide.kind==='helper'?button(guide.id+':help',guide.title||'Why this matters',()=>setOpenHelper(openHelper===guide.id?null:guide.id),{extra:{accessibilityState:{expanded:openHelper===guide.id}}}):null,
      guide.kind!=='helper'||openHelper===guide.id?h(Text,{style:guide.kind==='heading'?styles.label:styles.subtle},guide.text):null);
    const renderStep=(stepId,readOnly=false)=>{
      const blocks=groups(model.visibleControls(stepId)).map(group=>({order:group.field.order,element:renderField(group,readOnly)}));
      if(!readOnly)blocks.push(...model.guidance(stepId).map(guide=>({order:guide.order,element:renderGuidance(guide)})));
      return blocks.sort((a,b)=>a.order-b.order).map(block=>block.element);
    };
    const fields=isReview?steps.filter(s=>s.id!=='step0'&&s.id!=='step8').map(s=>h(View,{key:s.id},h(Text,{accessibilityRole:'header',style:styles.header},s.title),renderStep(s.id,true))):renderStep(step.id);
    return h(SafeAreaView,{style:styles.screen},h(ScrollView,{ref:scroll,contentContainerStyle:styles.content,keyboardShouldPersistTaps:'handled'},
      button('close','Back to your workspace',close),
      h(Text,{style:styles.subtle},`Step ${index+1} of ${steps.length}`),h(Text,{accessibilityRole:'header',style:styles.header},isReview?'Review your offer':step.title),
      step.id==='step1'&&role==='agent'&&profileDefaults?.role==='agent'?h(Text,{style:styles.subtle},'Your saved contact details are filled in where available. You can edit them for this offer.'):null,
      message?h(Text,{accessibilityLiveRegion:'polite',style:message==='Draft saved.'?styles.subtle:styles.error},message):null,
      fields,
      !isReview?model.outputs(step.id).map(output=>h(Text,{key:output.id,style:styles.subtle},output.text)):null,
      isReview?h(Text,{style:styles.subtle},'Review all selected terms and documents before signing or sending.'):null,
      index>0?button('previous','Previous step',()=>{Keyboard.dismiss();setIndex(Math.max(0,index-1));setOpenSelect(null);setMessage('');setValidation(null);}):null,
      button('save',busy==='save'?'Saving…':'Save draft',save,{disabled:!!busy||addressBusy||typeof onSave!=='function'}),
      isReview?button('review',busy==='review'?'Opening documents…':'Continue to documents',review,{primary:true,disabled:!!busy||addressBusy||typeof onReview!=='function'}):button('next',steps[index+1]?.id==='step8'?'Review offer':'Continue',next,{primary:true,disabled:!!busy||addressBusy})
    ));
  };
}
