import React from'react';
import{createNativeSupportScreen}from'../../src/support/native-support-screen.mjs';
import{HOME_OFFER_FLOW_COLORS as colors}from'../../src/theme/homeofferflow-colors.mjs';
export function supportHost(model,{onClose=()=>model.dispose()}={}){
 let cursor=0,jobs=[];const slots=[],effects=new Map(),nodes=[],alerts=[],updates=[],closeRequestRef={current:null};
 const api={...React,useRef:value=>{const i=cursor++;return slots[i]||(slots[i]={current:value});},useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],next=>{updates.push(next);slots[i]=typeof next==='function'?next(slots[i]):next;}];},useEffect:(fn,deps)=>{const i=cursor++,old=effects.get(i);if(!old||deps.some((v,j)=>old.deps[j]!==v))jobs.push(()=>{old?.cleanup?.();effects.set(i,{deps,fn,cleanup:fn()});});}};
 const Component=createNativeSupportScreen({React:api,colors,Alert:{alert:(...args)=>alerts.push(args)},Platform:{OS:'ios'},...Object.fromEntries(['SafeAreaView','View','Text','TextInput','Pressable','ScrollView','ActivityIndicator','KeyboardAvoidingView'].map(n=>[n,n]))});
 const walk=n=>{if(!n||typeof n!=='object')return;if(Array.isArray(n))return n.forEach(walk);nodes.push(n);walk(n.props.children);};
 const ui={model,nodes,alerts,updates,closeRequestRef,render(next){if(next)ui.model=next;cursor=0;nodes.length=0;ui.tree=Component({model:ui.model,onClose,closeRequestRef});walk(ui.tree);ui.text=nodes.flatMap(n=>typeof n.props.children==='string'?[n.props.children]:[]).join(' ');const batch=jobs;jobs=[];batch.forEach(fn=>fn());return ui;},button:label=>nodes.find(n=>n.props.accessibilityLabel===label),input:label=>nodes.find(n=>n.type==='TextInput'&&n.props.accessibilityLabel===label),choice:(label,option)=>nodes.find(n=>n.props.accessibilityLabel===label+': '+option),checkbox:()=>nodes.find(n=>n.props.accessibilityRole==='checkbox'),async flush(){await new Promise(r=>setImmediate(r));return ui.render();},unmount(){for(const e of effects.values())e.cleanup?.();},replay(){for(const e of effects.values())e.cleanup?.();for(const e of effects.values())e.cleanup=e.fn();}};
 return ui.render();
}
