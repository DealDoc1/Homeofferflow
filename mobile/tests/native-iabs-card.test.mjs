import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
const require=createRequire(import.meta.url),React=require('react');
const {transformSync}=require('@babel/core'),jsx=require('@babel/plugin-transform-react-jsx');
const source=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
const code=transformSync(source.slice(source.indexOf('function NativeIabsCard('),source.indexOf('function AgentOnboardingButton('))+'\nNativeIabsCard;',{babelrc:false,configFile:false,plugins:[[jsx,{runtime:'classic'}]]}).code;
const styles=vm.runInNewContext(source.slice(source.indexOf('const styles = StyleSheet.create('))+'\nstyles;',{colors,StyleSheet:{create:x=>x,absoluteFillObject:{}}});
const doc={id:'qa',original_filename:'QA IABS.pdf',byte_size:7,updated_at:'now'};
function render({document=null,loading=false,busy='',failed=false,message='',onLoad=async()=>document,onChoose=async()=>({name:'QA.pdf',bytes:new Uint8Array(7)}),onUpload=async()=>doc,onRemove=async()=>null,onOpenPdf=async()=>{},onChanged=()=>{},confirm=true}={}){
 const states=[document,loading,busy,message,failed],effects=[],refs=[],nodes=[];let index=0,confirmations=0;
 const Component=vm.runInNewContext(code,{React,styles,useState:()=>{const n=index++;return [states[n],x=>{states[n]=typeof x==='function'?x(states[n]):x}];},useRef:x=>{const r={current:x};refs.push(r);return r;},useEffect:fn=>effects.push(fn),Alert:{alert:(_t,_m,buttons)=>{confirmations++;buttons[confirm?1:0].onPress();}},View:'View',Text:'Text',Pressable:'Pressable'});
 const visit=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(visit);nodes.push(e);visit(e.props?.children);};
 visit(Component({onLoad,onChoose,onUpload,onRemove,onOpenPdf,onChanged}));
 return {states,effects,refs,nodes,button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),text:nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).join(' '),confirmations:()=>confirmations};
}
test('actual native card shows independent loading, failure/retry and saved filename states',()=>{
 assert.match(render({loading:true}).text,/Checking your saved IABS/);assert.doesNotMatch(render({loading:true}).text,/No IABS PDF/);
 const failed=render({failed:true,message:'Read failed'});assert.match(failed.text,/Check your saved IABS/);assert.ok(failed.button('Refresh saved IABS'));assert.doesNotMatch(failed.text,/No IABS PDF/);
 const saved=render({document:doc});assert.match(saved.text,/QA IABS.pdf/);assert.ok(saved.button('Open saved IABS PDF'));assert.doesNotMatch(saved.text,/browser|website/);
});
test('picker cancellation never uploads or confirms replacement',async()=>{
 let uploaded=0;const ui=render({document:doc,onChoose:async()=>null,onUpload:async()=>uploaded++});await ui.button('Upload or replace IABS PDF').props.onPress();assert.equal(uploaded,0);assert.equal(ui.confirmations(),0);assert.equal(ui.states[2],'');
});
test('replacement cancel leaves stored IABS untouched and first upload needs no replace dialog',async()=>{
 let uploaded=0;const canceled=render({document:doc,confirm:false,onUpload:async()=>uploaded++});await canceled.button('Upload or replace IABS PDF').props.onPress();assert.equal(uploaded,0);assert.equal(canceled.confirmations(),1);
 const initial=render({onUpload:async()=>{uploaded++;return doc;}});await initial.button('Upload or replace IABS PDF').props.onPress();assert.equal(uploaded,1);assert.equal(initial.confirmations(),0);assert.match(initial.states[3],/IABS saved privately/);
});
test('replace confirmation and account-aware upload use freshly loaded version, then refresh summary',async()=>{
 let expected,changed=0;const fresh={...doc,updated_at:'fresh'};
 const ui=render({document:doc,onLoad:async()=>fresh,onUpload:async(_s,d)=>{expected=d;return fresh;},onChanged:()=>changed++});await ui.button('Upload or replace IABS PDF').props.onPress();assert.equal(expected,fresh);assert.equal(ui.confirmations(),1);assert.equal(changed,1);assert.equal(ui.states[0],fresh);
});
test('rapid upload taps and preview taps cannot start duplicate actions',async()=>{
 let resolve,loads=0;const pending=new Promise(r=>{resolve=r});const ui=render({onLoad:async()=>{loads++;await pending;return null;},onChoose:async()=>null});const first=ui.button('Upload or replace IABS PDF').props.onPress();await ui.button('Upload or replace IABS PDF').props.onPress();assert.equal(loads,1);resolve();await first;
 let finish,opens=0;const wait=new Promise(r=>{finish=r});const preview=render({document:doc,onOpenPdf:async()=>{opens++;await wait;}});const p=preview.button('Open saved IABS PDF').props.onPress();await preview.button('Open saved IABS PDF').props.onPress();assert.equal(opens,1);finish();await p;
});
test('closing profile while picker is open discards result and never uploads',async()=>{
 let finish,uploads=0;const pending=new Promise(r=>{finish=r});const ui=render({onChoose:()=>pending,onUpload:async()=>uploads++});const cleanup=ui.effects[0]();await new Promise(r=>setImmediate(r));const action=ui.button('Upload or replace IABS PDF').props.onPress();await new Promise(r=>setImmediate(r));cleanup();finish({name:'QA.pdf'});await action;assert.equal(uploads,0);
});
test('uncertain save does not announce success or expose an old PDF action',async()=>{
 const ui=render({document:doc,onUpload:async()=>{throw Error('Save could not be confirmed');}});await ui.button('Upload or replace IABS PDF').props.onPress();assert.equal(ui.states[4],true);assert.match(ui.states[3],/could not be confirmed/);assert.doesNotMatch(ui.states[3],/saved privately/);
 const failed=render({document:doc,failed:true});assert.equal(failed.button('Open saved IABS PDF'),undefined);
});

test('native removal requires confirmation and only clears the card after confirmed server completion',async()=>{
 let removes=0;const canceled=render({document:doc,confirm:false,onRemove:async()=>removes++});await canceled.button('Remove saved IABS PDF').props.onPress();assert.equal(removes,0);assert.equal(canceled.states[0],doc);
 const confirmed=render({document:doc,onRemove:async expected=>{assert.equal(expected,doc);removes++;}});await confirmed.button('Remove saved IABS PDF').props.onPress();assert.equal(removes,1);assert.equal(confirmed.states[0],null);assert.match(confirmed.states[3],/IABS removed/);
});
test('failed removal retains document context with a recovery message and no false success',async()=>{
 const ui=render({document:doc,onRemove:async()=>{throw Error('Removal could not be confirmed');}});await ui.button('Remove saved IABS PDF').props.onPress();assert.equal(ui.states[0],doc);assert.equal(ui.states[4],true);assert.match(ui.states[3],/could not be confirmed/);assert.doesNotMatch(ui.states[3],/IABS removed/);
});
