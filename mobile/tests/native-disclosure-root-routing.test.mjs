import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createAccountRequestGate} from '../src/data/account-request-gate.mjs';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureWorkspaceScreen} from '../src/disclosure/disclosure-workspace-screen.mjs';
import {createDisclosureInterviewScreen} from '../src/disclosure/disclosure-interview-screen.mjs';
import {runSingleFlightAction} from '../src/data/single-flight-action.mjs';
import {disclosureRuntimeFixture,owner,id} from './helpers/disclosure-runtime-fixture.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
const code=app.slice(app.indexOf('  const openNativeDisclosures=useCallback'),app.indexOf('  const openGuidedForms = useCallback'))+'\nopenNativeDisclosures;';
function fixture(){
 const f=disclosureRuntimeFixture(),gate=createAccountRequestGate();gate.setUser(owner);
 const ref={current:null},cleanup={current:Promise.resolve(true)},alerts=[];
 const context={useCallback:fn=>fn,session:{user:{id:owner}},requestGateRef:{current:gate},nativeFlowRef:ref,nativeFlowOpenLockRef:{current:false},
  nativeOfferCacheCleanupRef:cleanup,iabsPickerCacheCleanupRef:{current:Promise.resolve(true)},AppState:{currentState:'active'},
  createDisclosureWorkspace,nativeDisclosureRuntime:f.runtime,setNativeFlow:value=>{context.rendered=value;},Alert:{alert:(...args)=>alerts.push(args)}};
 return {...f,gate,ref,cleanup,alerts,context,enter:vm.runInNewContext(code,context)};
}
test('actual root enters owned disclosure workspace with no API write or browser handoff',async()=>{
 const f=fixture();assert.equal(await f.enter(),true);assert.equal(f.ref.current.kind,'disclosures');assert.equal(f.ref.current.flow.userId,owner);
 assert.equal(f.calls.length,0);assert.equal(f.ids(),0);assert.doesNotMatch(code,/Linking|openURL|WebWorkspace/);
 assert.match(app,/<NativeDisclosureWorkspace key=.*model=\{nativeFlow.flow\} onClose=\{\(\)=>closeNativeOffer\(nativeFlow\)\}/);
 f.gate.setUser(null);f.gate.setUser(owner);assert.equal(f.ref.current.flow.isCurrent(),false);f.ref.current.flow.dispose();
});
test('root prevents duplicate and competing routes and refuses stale-account cleanup completion',async()=>{
 const f=fixture();let release;f.cleanup.current=new Promise(resolve=>release=resolve);const work=f.enter();assert.equal(await f.enter(),false);release(true);assert.equal(await work,true);assert.equal(await f.enter(),false);f.ref.current.flow.dispose();
 const g=fixture();g.ref.current={kind:'packages'};assert.equal(await g.enter(),false);
 const h=fixture();h.cleanup.current=new Promise(resolve=>release=resolve);const stale=h.enter();h.gate.setUser(null);h.gate.setUser(owner);release(true);assert.equal(await stale,false);assert.equal(h.ref.current,null);assert.equal(h.alerts.length,0);assert.equal(h.calls.length,0);
});
test('failed cache cleanup refuses disclosure entry and resets the root lock',async()=>{
 const f=fixture();f.cleanup.current=Promise.resolve(false);assert.equal(await f.enter(),false);assert.equal(f.ref.current,null);assert.equal(f.context.nativeFlowOpenLockRef.current,false);assert.equal(f.alerts.length,1);assert.match(f.alerts[0][1],/saved disclosures are unchanged/);assert.equal(f.calls.length,0);
});
test('actual root screen reopens and edits the same saved disclosure through shared runtime and SDK',async()=>{
 const f=fixture(),seed=await f.open();await seed.s.save(seed.model.collect());seed.s.dispose();assert.equal(await f.enter(),true);
 let closed=0;const ui=listingInterviewHost({model:f.ref.current.flow,onClose:()=>closed++},{factory:createDisclosureWorkspaceScreen});await ui.flush();
 await ui.button('Open last saved disclosure').props.onPress();ui.render();assert.match(ui.text,/2 Fictional QA Road/);
 await ui.button('Edit disclosure answers').props.onPress();ui.render();const child=listingInterviewHost(ui.tree.props,{factory:createDisclosureInterviewScreen});
 child.input('Property address').props.onChangeText('8 Updated QA Road');child.render();for(let i=0;i<40&&child.button('Continue');i++){child.button('Continue').props.onPress();child.render();}
 await child.button('Save disclosure draft').props.onPress();child.render();await child.button('Open latest saved disclosure').props.onPress();ui.render();assert.match(ui.text,/8 Updated QA Road/);assert.equal(f.creates(),1);assert.equal(f.records.get(id).intake.propertyAddress,'8 Updated QA Road');
 assert.equal(f.calls.filter(body=>body?.action==='update_native_disclosure_draft').length,1);
 assert.equal(f.calls.some(body=>/send|sign|attest/.test(body?.action||'')),false);
 await ui.button('Back to disclosures').props.onPress();ui.render();await ui.button('Back to your workspace').props.onPress();assert.equal(closed,1);child.unmount();ui.unmount();
});
test('root visibility rejects background saved-view acknowledgement; account epoch hides rendered content',async()=>{
 const f=fixture(),seed=await f.open();await seed.s.save(seed.model.collect());seed.s.dispose();await f.enter();
 const ui=listingInterviewHost({model:f.ref.current.flow,onClose(){}},{factory:createDisclosureWorkspaceScreen});await ui.flush();await ui.button('Open last saved disclosure').props.onPress();ui.render();
 f.context.AppState.currentState='background';ui.nodes.find(node=>node.props.onLayout).props.onLayout();await ui.flush();assert.equal(f.values.size,1);
 f.gate.setUser(null);f.gate.setUser(owner);ui.render();assert.equal(ui.tree,null);assert.equal(f.values.size,1);ui.unmount();
});
test('dashboard disclosure action shares single-flight lock and resets its visible busy state on failure',async()=>{
 const source=app.slice(app.indexOf('  const openDisclosures = ()'),app.indexOf('  const openGuidedForms = ()'))+'\nopenDisclosures;';
 let release,calls=0;const states=[],lock={current:false};const open=vm.runInNewContext(source,{runSingleFlightAction,documentWorkflowOpenLockRef:lock,setOpeningDocumentWorkflow:v=>states.push(v),onOpenDisclosures:()=>{calls++;return new Promise((_,reject)=>release=reject);}});
 const pending=open();await Promise.resolve();await open();assert.equal(calls,1);release(Error('fictional'));await assert.rejects(pending);assert.deepEqual(states,['disclosures','']);assert.equal(lock.current,false);
 assert.match(app,/onOpenDisclosures=\{openNativeDisclosures\}/);assert.match(app,/accessibilityLabel=\{openingDocumentWorkflow === 'disclosures'/);
});
