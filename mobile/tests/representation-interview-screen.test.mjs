import {packetOptions,packetSelection} from './helpers/representation-fixtures.mjs';
import {representationValidationError} from '../src/representation/representation-validation-feedback.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {createRepresentationInterviewScreen} from '../src/representation/representation-interview-screen.mjs';
import {createRepresentationInterviewModel} from '../src/representation/representation-interview-model.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
import {owner,sourceId,requestId,interviewValues as values} from './helpers/representation-fixtures.mjs';
const tick=()=>new Promise(r=>setImmediate(r));
const receipt=()=>({requestId,agreement:{id:'55555555-5555-4555-8555-555555555555',userId:owner,sourceId,formCode:'TXR-1507',status:'draft',version:'saved-version'}});
function render(props={}){
 let cursor=0,jobs=[],hardware;const slots=[],effects=new Map(),nodes=[],updates=[],alerts=[];
 const api={...React,useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],next=>{updates.push(next);slots[i]=typeof next==='function'?next(slots[i]):next;}];},useRef:value=>{const i=cursor++;return slots[i]||(slots[i]={current:value});},useEffect:(fn,deps)=>{const i=cursor++,old=effects.get(i);if(!old||deps.some((v,j)=>v!==old.deps[j]))jobs.push(()=>{old?.cleanup?.();effects.set(i,{deps,cleanup:fn()});});}};
 const Component=createRepresentationInterviewScreen({React:api,colors,Alert:{alert:(...args)=>alerts.push(args)},BackHandler:{addEventListener:(name,fn)=>{hardware=fn;return {remove(){}};}},...Object.fromEntries(['SafeAreaView','ScrollView','View','Text','TextInput','Pressable','DateInput','AddressInput'].map(name=>[name,name]))});
 const model=props.model||createRepresentationInterviewModel({formCode:'TXR-1507',userId:owner,initialValues:values});
 const walk=e=>{if(!e||typeof e!=='object')return;if(Array.isArray(e))return e.forEach(walk);nodes.push(e);walk(e.props.children);};
 const ui={props:{model,userId:owner,sourceId,sourceRevision:'2026-06-15',isCurrent:()=>true,onClose(){},onSave:async()=>receipt(),...props},nodes,updates,alerts,render(next){if(next)ui.props={...ui.props,...next};cursor=0;nodes.length=0;walk(Component(ui.props));ui.text=nodes.filter(n=>n.type==='Text').flatMap(n=>n.props.children).join(' ');const batch=jobs;jobs=[];batch.forEach(fn=>fn());return ui;},button:label=>nodes.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel===label),input:label=>nodes.find(n=>n.type==='TextInput'&&n.props.accessibilityLabel===label),back:()=>hardware?.(),unmount(){for(const e of effects.values())e.cleanup?.();},review(){for(let i=0;i<8&&ui.button('Continue');i++){ui.button('Continue').props.onPress();ui.render();}assert.ok(ui.button('Save agreement draft'));return ui;}};
 return ui.render();
}
test('Back retains unsaved representation answers until an explicit single-use discard decision',()=>{
 let closed=0;const ui=render({onClose:()=>closed++});ui.input('Client 1 full name').props.onChangeText('Retained client');ui.render();
 ui.back();ui.back();assert.equal(closed,0);assert.equal(ui.alerts.length,1);
 const old=ui.alerts[0];old[2][0].onPress();ui.back();assert.equal(ui.alerts.length,2);
 old[2][1].onPress();old[2][0].onPress();assert.equal(closed,0);
 ui.input('Client 1 full name').props.onChangeText('Unintended change');ui.button('Continue').props.onPress();ui.render();
 assert.equal(ui.input('Client 1 full name').props.value,'Retained client');
 const leave=ui.alerts[1][2][1].onPress;leave();leave();assert.equal(closed,1);ui.unmount();
});

test('an uncertain representation save warns before leaving and retains its recovery action',async()=>{
 let closed=0;const ui=render({onSave:async()=>{throw Error('Unconfirmed');},onRecover:async()=>({kind:'not_found'}),onClose:()=>closed++});
 ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();
 ui.back();assert.equal(closed,0);assert.equal(ui.alerts.length,1);assert.match(ui.alerts[0][1],/unconfirmed|recovery/i);
 ui.alerts[0][2][0].onPress();assert.ok(ui.button('Check saved agreement'));ui.unmount();
});

test('pristine and saved representation exits navigate once without a discard prompt',async()=>{
 for(const saved of [false,true]){
  let closed=0;const ui=render({onClose:()=>closed++});
  if(saved){ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();}
  const back=ui.button('Back to your workspace').props.onPress;back();back();
  assert.equal(closed,1);assert.equal(ui.alerts.length,0);ui.unmount();
 }
});

test('discard prompts from replaced or unmounted representation interviews cannot navigate',()=>{
 let closed=0;const ui=render({onClose:()=>closed++});ui.input('Client 1 full name').props.onChangeText('Previous client');ui.back();
 const old=ui.alerts[0],next=createRepresentationInterviewModel({formCode:'TXR-1507',userId:owner,initialValues:values});
 ui.render({model:next});old[2][1].onPress();assert.equal(closed,0);
 ui.input('Client 1 full name').props.onChangeText('Current client');ui.back();const pending=ui.alerts[1];
 ui.unmount();pending[2][1].onPress();assert.equal(closed,0);
});
test('source-derived native questions show white inputs, preserve edits and do not automatically save',()=>{let saves=0;const ui=render({onSave:async()=>saves++});assert.match(ui.text,/Straightforward representation agreement/);assert.equal(saves,0);const input=ui.input('Client 1 full name');assert.equal(input.props.style.color,colors.ink);input.props.onChangeText('Changed client');ui.render();assert.equal(ui.input('Client 1 full name').props.value,'Changed client');ui.button('Continue').props.onPress();ui.render();assert.equal(ui.nodes.filter(n=>n.type==='DateInput').length,2);ui.button('Back').props.onPress();ui.render();assert.equal(ui.input('Client 1 full name').props.value,'Changed client');});
test('empty required entries stay on their step with actionable field feedback',()=>{const model=createRepresentationInterviewModel({formCode:'TXR-1507',userId:owner}),ui=render({model});ui.button('Continue').props.onPress();ui.render();assert.match(ui.text,/Complete client 1 full name/);assert.match(ui.text,/Client information/);assert.equal(ui.button('Save agreement draft'),undefined);});
test('service choices use source visibility and notices; no hidden compensation appears in review',()=>{const ui=render();ui.button('Continue').props.onPress();ui.render();ui.button('Continue').props.onPress();ui.render();ui.button('Services: Showing Services').props.onPress();ui.render();assert.match(ui.text,/uses only the showing fee/);ui.input('Showing Services execution fee').props.onChangeText('0');ui.render();ui.review();assert.doesNotMatch(ui.text,/Purchase compensation/);assert.match(ui.text,/Showing Services/);});
test('long form uses native address/date adapters and exposes every source client field',()=>{const model=createRepresentationInterviewModel({formCode:'TXR-1501',userId:owner,initialValues:values}),ui=render({model});assert.equal(ui.nodes.filter(n=>n.type==='AddressInput').length,1);assert.ok(ui.input('Client email'));ui.review();assert.match(ui.text,/qa@example.test/);assert.match(ui.text,/Apply toward other fees/);});
test('only explicit confirmed saves lock the draft and expose saved-review handoff, without claiming signing',async()=>{let saves=0,opened;const ui=render({onSave:async answers=>{saves++;assert.equal(answers.compensation.purchaseFlatFee,'0');return receipt();},onSaved:async value=>opened=value});ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();assert.equal(saves,1);assert.match(ui.text,/Agreement draft saved/);assert.equal(ui.button('Save agreement draft'),undefined);assert.doesNotMatch(ui.text,/invitations were sent/);await ui.button('Review saved agreement').props.onPress();assert.equal(opened.agreement.id,receipt().agreement.id);});
test('undefined or wrong owner/source save results never claim success and offer explicit recovery',async()=>{for(const result of [undefined,{agreement:{...receipt().agreement,userId:'44444444-4444-4444-8444-444444444444'}},{agreement:{...receipt().agreement,sourceId:requestId}}]){const ui=render({onSave:async()=>result,onRecover:async()=>({kind:'not_found'})});ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();assert.doesNotMatch(ui.text,/draft saved/);assert.match(ui.text,/could not be confirmed/);assert.ok(ui.button('Check saved agreement'));await ui.button('Check saved agreement').props.onPress();ui.render();assert.match(ui.text,/reuse the same request/);}});
test('pending save shares a synchronous input/Back/duplicate lock and preserves the entered snapshot',async()=>{let resolve,saves=0,closed=0;const gate=new Promise(r=>resolve=r),ui=render({onSave:async()=>{saves++;return gate;},onClose:()=>closed++});ui.review();const button=ui.button('Save agreement draft'),first=button.props.onPress();await button.props.onPress();ui.back();assert.equal(saves,1);assert.equal(closed,0);ui.render();assert.equal(ui.button('Back').props.disabled,true);resolve(receipt());await first;});
test('closed account contexts or replaced models suppress late completion and private rendering',async()=>{for(const replace of [false,true]){let resolve,current=true;const gate=new Promise(r=>resolve=r),ui=render({isCurrent:()=>current,onSave:()=>gate});ui.review();const pending=ui.button('Save agreement draft').props.onPress();if(replace)ui.render({model:createRepresentationInterviewModel({formCode:'TXR-1507',userId:owner})});else{current=false;ui.render();assert.equal(ui.nodes.length,0);}const before=ui.updates.length;resolve(receipt());await pending;assert.equal(ui.updates.length,before);}});
test('mismatched account cannot render another model, and raw service diagnostics are not shown',async()=>{const other=render({userId:'44444444-4444-4444-8444-444444444444'});assert.equal(other.nodes.length,0);const ui=render({onSave:async()=>{throw Error('PRIVATE_TOKEN');}});ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();assert.doesNotMatch(ui.text,/PRIVATE_TOKEN/);assert.equal(ui.props.model.getValues().clientOne,'QA Client 李');});

test('native address selection fills only the current client address/city line and ignores stale callbacks',()=>{let current=true;const model=createRepresentationInterviewModel({formCode:'TXR-1501',userId:owner,initialValues:values}),ui=render({model,isCurrent:()=>current});const address=ui.nodes.find(n=>n.type==='AddressInput');address.props.onResolved({street:'2 QA Road',cityStateZip:'Plano TX 75024'});ui.render();assert.equal(model.getValues().clientAddress,'2 QA Road');assert.equal(model.getValues().clientCityStateZip,'Plano TX 75024');assert.equal(model.getValues().clientOne,values.clientOne);current=false;address.props.onResolved({street:'STALE',cityStateZip:'STALE'});assert.equal(model.getValues().clientAddress,'2 QA Road');});
test('recovering an existing sent agreement never calls it an unsent draft or offers another save',async()=>{const ui=render({onSave:async()=>{throw Error('lost');},onRecover:async()=>({...receipt(),kind:'saved_agreement',agreement:{...receipt().agreement,status:'sent',documentId:'existing'}})});ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();await ui.button('Check saved agreement').props.onPress();ui.render();assert.match(ui.text,/current signing status/);assert.doesNotMatch(ui.text,/Agreement draft saved/);assert.equal(ui.button('Save agreement draft'),undefined);});

test('server business feedback returns to the affected questions, preserves entries and allows safe recovery or correction',async()=>{
 let attempts=0;const ui=render({onRecover:async()=>({kind:'not_found'}),onSave:async()=>{if(++attempts===1)throw representationValidationError('Term end date cannot be before the term start date.');return receipt();}});
 ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();assert.match(ui.text,/Service area and dates/);assert.match(ui.text,/end date cannot be before/);assert.ok(ui.button('Check saved agreement'));assert.equal(ui.props.model.getValues().clientOne,values.clientOne);
 ui.nodes.find(n=>n.type==='DateInput'&&n.props.label==='Term ends').props.onChange('2027-02-08');ui.render();ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();assert.match(ui.text,/Agreement draft saved/);assert.equal(attempts,2);
});
test('rejected requests retain recovery of a prior saved agreement and ignore late validation after disposal',async()=>{
 const ui=render({onSave:async()=>{throw representationValidationError('Each client must be listed only once.');},onRecover:async()=>({...receipt(),kind:'saved_agreement'})});ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();assert.match(ui.text,/Client information/);await ui.button('Check saved agreement').props.onPress();ui.render();assert.match(ui.text,/Agreement draft saved/);
 let reject,current=true;const later=new Promise((_,no)=>reject=no),closed=render({isCurrent:()=>current,onSave:()=>later});closed.review();const work=closed.button('Save agreement draft').props.onPress();current=false;closed.props.model.dispose();const before=closed.updates.length;reject(representationValidationError('Each client must be listed only once.'));await work;assert.equal(closed.updates.length,before);
});

test('native packet checkboxes require explicit notice role/ack, show saved IABS, and review every selected document',()=>{
 const model=createRepresentationInterviewModel({formCode:'TXR-1507',userId:owner,initialValues:values,packetOptions:packetOptions()}),ui=render({model});for(let i=0;i<5;i++){ui.button('Continue').props.onPress();ui.render();}assert.match(ui.text,/Packet documents/);assert.match(ui.text,/QA IABS.pdf/);const notice=ui.button('General Information and Notice to Consumers (TXR-1506)');assert.equal(notice.props.accessibilityRole,'checkbox');assert.equal(notice.props.accessibilityState.checked,false);notice.props.onPress();ui.render();ui.button('Continue').props.onPress();ui.render();assert.match(ui.text,/Choose Buyer or Tenant/);ui.button('Consumer transaction role: Buyer').props.onPress();ui.render();ui.button('I confirm the consumer will receive, read, and acknowledge this general information notice. This notice does not create representation.').props.onPress();ui.render();ui.button('My saved IABS (information only)').props.onPress();ui.render();ui.button('Continue').props.onPress();ui.render();assert.match(ui.text,/Review your entries/);assert.match(ui.text,/My saved IABS/);assert.deepEqual(model.collect().documentPackage,packetSelection());
});
test('document refresh locks edits and ignores stale selection callbacks while preserving term entries',async()=>{
 let release;const gate=new Promise(r=>release=r),model=createRepresentationInterviewModel({formCode:'TXR-1507',userId:owner,initialValues:values,packetOptions:packetOptions()}),ui=render({model,onRefreshDocuments:async()=>{await gate;const next=packetOptions();next.iabs.updatedAt='new';model.setPacketOptions(next);}});for(let i=0;i<5;i++){ui.button('Continue').props.onPress();ui.render();}const old=ui.button('My saved IABS (information only)'),pending=ui.button('Refresh document availability').props.onPress();old.props.onPress();assert.equal(model.getValues().includeAgentIabs,false);release();await pending;ui.render();old.props.onPress();assert.equal(model.getValues().includeAgentIabs,false);assert.equal(model.getValues().clientOne,values.clientOne);ui.button('My saved IABS (information only)').props.onPress();assert.equal(model.getValues().includeAgentIabs,true);assert.equal(model.collect().documentPackage.expectedIabs.updatedAt,'new');
});
test('server IABS snapshot refusal returns to packet choices with refresh and recovery available, preserving every answer',async()=>{
 const model=createRepresentationInterviewModel({formCode:'TXR-1507',userId:owner,initialValues:values,packetOptions:packetOptions()});model.set('includeAgentIabs',true);const ui=render({model,onRefreshDocuments:async()=>{},onRecover:async()=>({kind:'not_found'}),onSave:async()=>{throw representationValidationError('Your saved IABS changed after this draft was prepared. Reopen the draft to include the current copy.');}});ui.review();await ui.button('Save agreement draft').props.onPress();ui.render();assert.match(ui.text,/Packet documents/);assert.ok(ui.button('Refresh document availability'));assert.ok(ui.button('Check saved agreement'));assert.equal(model.getValues().includeAgentIabs,true);assert.equal(model.getValues().clientOne,values.clientOne);
});
