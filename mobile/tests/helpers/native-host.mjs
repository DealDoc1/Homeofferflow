import React from 'react';
export function createNativeHost(){
 let current;
 const hooks={...React,useState(initial){const frame=current,index=frame.cursor++;if(!(index in frame.slots))frame.slots[index]=typeof initial==='function'?initial():initial;return [frame.slots[index],next=>{frame.updates.push(next);frame.slots[index]=typeof next==='function'?next(frame.slots[index]):next;}];},useRef(value){const frame=current,index=frame.cursor++;return frame.slots[index]||(frame.slots[index]={current:value});},useEffect(fn,deps){const frame=current,index=frame.cursor++,old=frame.effects.get(index);if(!old||deps.some((v,i)=>v!==old.deps[i]))frame.jobs.push(()=>{old?.cleanup?.();frame.effects.set(index,{deps,cleanup:fn()});});}};
 return {React:hooks,frame(Component,props){const frame={props,slots:[],effects:new Map(),jobs:[],updates:[],nodes:[],cursor:0,
  render(next){if(next)frame.props={...frame.props,...next};frame.cursor=0;frame.nodes=[];current=frame;const element=Component(frame.props);current=null;const visit=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(visit);frame.nodes.push(e);visit(e.props?.children);};visit(element);frame.text=frame.nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).join(' ');const jobs=frame.jobs;frame.jobs=[];jobs.forEach(fn=>fn());return frame;},
  button:label=>frame.nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),find:type=>frame.nodes.find(n=>n.type===type),unmount(){for(const e of frame.effects.values())e.cleanup?.();}};return frame.render();}};
}
