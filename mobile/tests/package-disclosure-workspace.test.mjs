import test from 'node:test';
import assert from 'node:assert/strict';
import {packageFormFixture,owner} from './helpers/package-form-fixture.mjs';
import {disclosureRuntimeFixture} from './helpers/disclosure-runtime-fixture.mjs';
import {packageDetailsHost} from './helpers/package-client-details-host.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
import {createPackagePreparationWorkspace} from '../src/packages/package-preparation-workspace.mjs';
import {createPackagePreparationScreen} from '../src/packages/package-preparation-screen.mjs';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureWorkspaceScreen} from '../src/disclosure/disclosure-workspace-screen.mjs';
async function fixture({water=false,bindings=true}={}){
 const p=packageFormFixture('TXR-1101'),d=disclosureRuntimeFixture();p.saved.documents.push('TREC-55-1');if(water)p.saved.documents.push('TREC-61-0');
 const model=p.model(),opened=[];
 const parent=packageDetailsHost(model,{userId:owner,formRuntime:p.runtime},ui=>createPackagePreparationWorkspace({React:ui.React,
  PreparationScreen:'PreparationScreen',RepresentationWorkspace:'RepresentationWorkspace',ListingWorkspace:'ListingWorkspace',
  ...(bindings?{DisclosureWorkspace:'DisclosureWorkspace',createDisclosureWorkspace:options=>{const child=createDisclosureWorkspace({...options,runtime:d.runtime,isVisible:()=>d.flags.foreground!==false});opened.push(child);return child;}}:{})}));
 await model.load();parent.render();
 const preparation=()=>parent.nodes.find(n=>n.type==='PreparationScreen');
 const enter=async(code='TREC-55-1')=>{const result=await model.prepare(code,preparation().props.onPrepare);parent.render();return result;};
 return{p,d,model,parent,opened,preparation,enter};
}
test('selected seller package opens existing disclosure history and returns to the same live package without source creation or automatic selection',async()=>{
 const f=await fixture(),seed=await f.d.open();await seed.s.save(seed.model.collect());seed.s.dispose();
 const original=structuredClone(f.model.getSnapshot().package);assert.equal(f.preparation().props.canPrepareDocument('TREC-55-1'),true);assert.equal(await f.enter(),true);
 const node=f.parent.nodes.find(n=>n.type==='DisclosureWorkspace');assert.ok(node);const child=listingInterviewHost(node.props,{factory:createDisclosureWorkspaceScreen});await child.flush();
 await child.button('Open last saved disclosure').props.onPress();child.render();assert.match(child.text,/2 Fictional QA Road/);
 await child.button('Back to disclosures').props.onPress();child.render();await child.button('Back to document package').props.onPress();await f.parent.flush();
 assert.ok(f.preparation());assert.deepEqual(f.model.getSnapshot().package,original);assert.deepEqual(f.model.getSnapshot().selected,[]);assert.equal(f.model.isCurrent(),true);
 assert.match(f.preparation().props.notice,/seller-reviewed/);assert.match(f.preparation().props.notice,/does not add it to the package/);assert.equal(f.d.creates(),1);assert.equal(f.d.calls.some(b=>/sign|send|attest/.test(b?.action||'')),false);child.unmount();f.parent.unmount();
});
test('water notice shares the existing disclosure workspace; double preparation cannot mount a competing child',async()=>{
 const f=await fixture({water:true}),prepare=f.preparation().props.onPrepare;assert.equal(await f.enter('TREC-61-0'),true);assert.equal(f.opened.length,1);
 await assert.rejects(prepare({package:f.p.saved,documentCode:'TREC-55-1'}));assert.equal(f.opened.length,1);
 assert.equal(await f.model.prepare('IABS',()=>{}),false);assert.equal(f.d.creates(),0);assert.equal(f.d.calls.length,0);assert.equal(f.model.isCurrent(),true);f.parent.unmount();await new Promise(r=>setImmediate(r));assert.equal(f.opened[0].isCurrent(),false);
});
test('missing disclosure bindings keep preparation unavailable rather than route to a listing or browser',async()=>{
 const f=await fixture({bindings:false});assert.equal(f.preparation().props.canPrepareDocument('TREC-55-1'),false);assert.equal(await f.enter(),false);assert.equal(f.opened.length,0);assert.equal(f.d.calls.length,0);f.parent.unmount();
});
test('stale package callback and account switch cannot mount or reveal a disclosure child',async()=>{
 const f=await fixture(),prepare=f.preparation().props.onPrepare;await assert.rejects(prepare({package:{...f.p.saved,version:99},documentCode:'TREC-55-1'}));assert.equal(f.opened.length,0);
 await assert.rejects(prepare({package:f.p.saved,documentCode:'TREC-61-0'}));assert.equal(f.opened.length,0);
 await f.enter();const node=f.parent.nodes.find(n=>n.type==='DisclosureWorkspace');f.p.flags.current=false;f.parent.render();assert.equal(f.parent.tree,null);assert.equal(node.props.model.isCurrent(),false);node.props.onClose();assert.equal(f.preparation(),undefined);f.parent.unmount();
});
test('reviewed-disclosure screen wording opens saved work and keeps the seller-review prerequisite visible',async()=>{
 const f=await fixture({water:true}),screen=packageDetailsHost(f.model,{...f.preparation().props},createPackagePreparationScreen);await screen.flush();
 assert.ok(screen.button('Open seller disclosures for TREC-55-1'));assert.ok(screen.button('Open seller disclosures for TREC-61-0'));assert.equal(screen.button('Prepare TREC-55-1'),undefined);assert.match(screen.text,/reviewed by its seller/);assert.match(screen.text,/Draft answers must be reviewed/);screen.unmount();f.parent.unmount();
});
