import {createAddressPicker} from './address-picker.mjs';

export function createNativeAddressInput({React,View,Text,TextInput,Pressable,colors}){
  const h=React.createElement,{useState,useEffect,useRef}=React;
  const styles={list:{borderColor:colors.line,borderWidth:1,borderRadius:8,backgroundColor:colors.card,marginTop:6,padding:8},item:{minHeight:48,padding:12,justifyContent:'center',borderBottomWidth:1,borderColor:colors.line},text:{color:colors.ink,fontSize:15,lineHeight:22},hint:{color:colors.muted,fontSize:13,lineHeight:19,marginTop:6},attribution:{color:'#ffffff',fontSize:14,fontWeight:'400',fontStyle:'normal',marginTop:8},action:{minHeight:48,padding:12,justifyContent:'center'}};
  return function NativeAddressInput({fieldId,value,onChangeText,onSelectAddress,onSelecting=()=>{},lookup,disabled=false,contextKey='',inputProps={},debounceMs=300}){
    const latest=useRef(null),picker=useRef(null);
    latest.current={lookup,fieldId,disabled,contextKey,onSelectAddress,onChangeText,onSelecting};
    const [result,setResult]=useState({lookup,fieldId,contextKey,status:'idle',suggestions:[],message:''});
    useEffect(()=>{
      let active=true;
      const valid=()=>active&&latest.current.lookup===lookup&&latest.current.fieldId===fieldId&&latest.current.contextKey===contextKey&&!latest.current.disabled&&(lookup.isCurrent?.()??true);
      const instance=createAddressPicker({...lookup,debounceMs,isCurrent:valid,
        onChange:state=>{if(active){setResult({lookup,fieldId,contextKey,...state});latest.current.onSelecting(state.status==='selecting');}},
        onSelect:selection=>{if(valid())latest.current.onSelectAddress(selection);}});
      picker.current=instance;
      setResult({lookup,fieldId,contextKey,status:'idle',suggestions:[],message:''});
      return()=>{active=false;instance.dispose();latest.current.onSelecting(false);if(picker.current===instance)picker.current=null;};
    },[lookup,fieldId,debounceMs,contextKey,disabled]);
    const state=!disabled&&result.lookup===lookup&&result.fieldId===fieldId&&result.contextKey===contextKey?result:{status:'idle',suggestions:[],message:''};
    const suggestions=!disabled&&state.query===value?state.suggestions:[];
    const change=text=>{if(latest.current.disabled)return;latest.current.onChangeText(text);picker.current?.update(text);};
    const action=(label,onPress,key=label)=>h(Pressable,{key,accessibilityRole:'button',accessibilityLabel:label,disabled,accessibilityState:{disabled},onPress,style:styles.action},h(Text,{style:styles.text},label));
    return h(View,null,h(TextInput,{...inputProps,value,editable:!disabled,autoComplete:'street-address',textContentType:'fullStreetAddress',autoCapitalize:'none',autoCorrect:false,accessibilityRole:'combobox',accessibilityState:{disabled,expanded:suggestions.length>0},onChangeText:change,onFocus:event=>{inputProps.onFocus?.(event);if(!latest.current.disabled)picker.current?.update(value);}}),
      suggestions.length?h(View,{accessibilityLabel:'Address suggestions',style:styles.list},suggestions.map(item=>h(Pressable,{key:item.placeId,accessibilityRole:'button',accessibilityLabel:`Use address: ${item.label}`,disabled,accessibilityState:{disabled},onPress:()=>picker.current?.select(item.placeId),style:styles.item},h(Text,{style:styles.text},item.label))),h(Text,{accessibilityLabel:'Google Maps',numberOfLines:1,style:styles.attribution},'Google Maps'),action('Use the address I typed',()=>picker.current?.cancel())):null,
      ['waiting','loading','selecting'].includes(state.status)?h(Text,{accessibilityLiveRegion:'polite',style:styles.hint},state.status==='selecting'?'Loading the selected address…':'Searching addresses…'):state.message?h(Text,{accessibilityLiveRegion:'polite',style:styles.hint},state.message):null,
      !disabled&&['error','unavailable'].includes(state.status)?action('Try address search again',()=>picker.current?.retry()):null);
  };
}
