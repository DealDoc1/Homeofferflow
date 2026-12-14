import React from 'react';import vm from 'node:vm';import{readFileSync}from'node:fs';import{createRequire}from'node:module';
import * as workspace from '../../src/data/agent-workspace.mjs';
import {describeOfferForAccessibility} from '../../src/data/offer-accessibility-context.mjs';
import {describeSigningRefreshResult} from '../../src/data/signing-refresh-message.mjs';
import {runSingleFlightAction} from '../../src/data/single-flight-action.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../../src/theme/homeofferflow-colors.mjs';
const require=createRequire(import.meta.url),{transformSync}=require('@babel/core'),jsx=require('@babel/plugin-transform-react-jsx');
const source=readFileSync(new URL('../../App.jsx',import.meta.url),'utf8');
const compiled=transformSync(source.slice(source.indexOf('function statusColor('),source.indexOf('function OfferReviewScreen('))+'\nOfferCard;',{babelrc:false,configFile:false,plugins:[[jsx,{runtime:'classic'}]]}).code;
const styles=vm.runInNewContext(source.slice(source.indexOf('const styles = StyleSheet.create('))+'\nstyles;',{colors,StyleSheet:{create:x=>x,absoluteFillObject:{}}});
export function offerCardHost(props){
 let cursor=0;const slots=[],effects=new Map(),nodes=[],changes=[];
 const context={React,colors,styles,...workspace,describeOfferForAccessibility,describeSigningRefreshResult,runSingleFlightAction,
  useState:initial=>{const index=cursor++;if(!(index in slots))slots[index]=typeof initial==='function'?initial():initial;return[slots[index],next=>{changes.push(next);slots[index]=typeof next==='function'?next(slots[index]):next;}];},
  useRef:value=>{const index=cursor++;return slots[index]||(slots[index]={current:value});},
  useEffect:(fn,deps)=>{const index=cursor++,prior=effects.get(index);if(!prior||deps.some((v,i)=>v!==prior.deps[i])){prior?.cleanup?.();effects.set(index,{deps,cleanup:fn()});}},
  ...Object.fromEntries(['View','Text','Pressable','ActivityIndicator'].map(name=>[name,name]))};
 const Component=vm.runInNewContext(compiled,context),walk=node=>{if(!node||typeof node!=='object')return;if(Array.isArray(node))return node.forEach(walk);nodes.push(node);walk(node.props.children);};
 const ui={props,nodes,changes,render(next){if(next)ui.props={...ui.props,...next};cursor=0;nodes.length=0;ui.tree=Component(ui.props);walk(ui.tree);ui.text=nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).join(' ');return ui;},button:prefix=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel?.startsWith(prefix)),unmount(){for(const effect of effects.values())effect.cleanup?.();}};
 return ui.render();
}
