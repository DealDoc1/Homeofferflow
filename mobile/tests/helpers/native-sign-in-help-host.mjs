import React from'react';
import{createNativeSignInHelpScreen}from'../../src/help/native-sign-in-help-screen.mjs';
import{HOME_OFFER_FLOW_COLORS as colors}from'../../src/theme/homeofferflow-colors.mjs';
export function helpHost(props={}){
 let cursor=0,jobs=[];const slots=[],effects=new Map(),nodes=[],updates=[];
 const api={...React,useRef:v=>{const i=cursor++;return slots[i]||(slots[i]={current:v});},useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],next=>{updates.push(next);slots[i]=typeof next==='function'?next(slots[i]):next;}];},useEffect:(fn,deps)=>{const i=cursor++,old=effects.get(i);if(!old||deps.some((v,j)=>old.deps[j]!==v))jobs.push(()=>{old?.cleanup?.();effects.set(i,{deps,fn,cleanup:fn()});});}};
 const Component=createNativeSignInHelpScreen({React:api,colors,...Object.fromEntries(['SafeAreaView','ScrollView','View','Text','Pressable'].map(n=>[n,n]))});
 const walk=n=>{if(!n||typeof n!=='object')return;if(Array.isArray(n))return n.forEach(walk);nodes.push(n);walk(n.props.children);};
 const ui={nodes,updates,props:{onBack(){},onPrivacy(){},onOpenEmail(){},...props},render(){cursor=0;nodes.length=0;ui.tree=Component(ui.props);walk(ui.tree);ui.text=nodes.flatMap(n=>typeof n.props.children==='string'?[n.props.children]:[]).join(' ');const batch=jobs;jobs=[];batch.forEach(fn=>fn());return ui;},button:label=>nodes.find(n=>n.props.accessibilityLabel===label),unmount(){for(const e of effects.values())e.cleanup?.();}};
 return ui.render();
}
