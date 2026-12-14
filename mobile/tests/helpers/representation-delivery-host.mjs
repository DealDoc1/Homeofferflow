import React from 'react';
import {createRepresentationDeliveryScreen} from '../../src/representation/representation-delivery-screen.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../../src/theme/homeofferflow-colors.mjs';
export function representationDeliveryHost(review,{factory=createRepresentationDeliveryScreen,props={},bindings={}}={}){
 let cursor=0,jobs=[],hardware,closed=0;const slots=[],effects=new Map(),nodes=[];
 const api={...React,useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],next=>slots[i]=typeof next==='function'?next(slots[i]):next];},useRef:initial=>{const i=cursor++;return slots[i]||(slots[i]={current:initial});},useEffect:(fn,deps)=>{const i=cursor++,old=effects.get(i);if(!old||deps.some((v,j)=>v!==old.deps[j]))jobs.push(()=>{old?.cleanup?.();effects.set(i,{deps,fn,cleanup:fn()});});}};
 const Component=factory({...bindings,React:api,colors,BackHandler:{addEventListener:(_,fn)=>{hardware=fn;return{remove(){}};}},...Object.fromEntries(['SafeAreaView','ScrollView','View','Text','TextInput','Pressable','ActivityIndicator'].map(name=>[name,name]))});
 const walk=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(walk);nodes.push(e);walk(e.props.children);};
 const ui={review,nodes,tree:null,text:'',render(next){if(next)ui.review=next;cursor=0;nodes.length=0;ui.tree=Component({...props,review:ui.review,onBack:()=>closed++});walk(ui.tree);ui.text=nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).join(' ');const batch=jobs;jobs=[];batch.forEach(fn=>fn());return ui;},button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),input:label=>nodes.find(n=>n.type==='TextInput'&&n.props.accessibilityLabel===label),checkbox:()=>nodes.find(n=>n.props.accessibilityRole==='checkbox'),back:()=>hardware?.(),closed:()=>closed,unmount(){for(const effect of effects.values())effect.cleanup?.();},replay(){for(const effect of effects.values())effect.cleanup?.();for(const effect of effects.values())effect.cleanup=effect.fn();},async flush(){await new Promise(r=>setImmediate(r));ui.render();}};
 return ui.render();
}
