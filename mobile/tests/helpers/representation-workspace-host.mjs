import React from 'react';
import {createRepresentationWorkspace} from '../../src/representation/representation-workspace.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../../src/theme/homeofferflow-colors.mjs';
export function representationWorkspaceHost(props,{factory=createRepresentationWorkspace}={}) {
 let cursor=0,jobs=[],hardware;const slots=[],effects=new Map(),nodes=[],updates=[],alerts=[];
 const api={...React,useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],next=>{updates.push(next);slots[i]=typeof next==='function'?next(slots[i]):next;}];},useRef:value=>{const i=cursor++;return slots[i]||(slots[i]={current:value});},useEffect:(fn,deps)=>{const i=cursor++,old=effects.get(i);if(!old||deps.some((v,j)=>v!==old.deps[j]))jobs.push(()=>{old?.cleanup?.();effects.set(i,{deps,fn,cleanup:fn()});});}};
 const Component=factory({React:api,colors,Alert:{alert:(...args)=>alerts.push(args)},BackHandler:{addEventListener:(_,fn)=>{hardware=fn;return {remove(){}};}},...Object.fromEntries(['SafeAreaView','ScrollView','View','Text','Pressable','ActivityIndicator','InterviewScreen','DocumentReviewScreen','DeliveryReviewScreen'].map(name=>[name,name]))});
 const walk=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(walk);nodes.push(e);walk(e.props.children);};
 const ui={props,nodes,updates,alerts,render(next){if(next)ui.props={...ui.props,...next};cursor=0;nodes.length=0;walk(Component(ui.props));ui.text=nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).join(' ');const batch=jobs;jobs=[];batch.forEach(fn=>fn());return ui;},button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),interview:()=>nodes.find(n=>n.type==='InterviewScreen'),back:()=>hardware?.(),unmount(){for(const effect of effects.values())effect.cleanup?.();},replay(){for(const effect of effects.values())effect.cleanup?.();for(const effect of effects.values())effect.cleanup=effect.fn();},async flush(){await new Promise(r=>setImmediate(r));return ui.render();}};
 return ui.render();
}
