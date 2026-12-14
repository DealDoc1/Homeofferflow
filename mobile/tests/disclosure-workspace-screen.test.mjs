import test from 'node:test';
import assert from 'node:assert/strict';
import {disclosureRuntimeFixture,owner,id} from './helpers/disclosure-runtime-fixture.mjs';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureInterviewScreen} from '../src/disclosure/disclosure-interview-screen.mjs';
import {createDisclosureWorkspaceScreen} from '../src/disclosure/disclosure-workspace-screen.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
async function fixture(seed=true){const f=disclosureRuntimeFixture();if(seed){const{s,model}=await f.open();model.set('seller.notes','Saved QA detail — 李');await s.save(model.collect());s.dispose();}
 const model=createDisclosureWorkspace({runtime:f.runtime,userId:owner,isCurrent:()=>f.flags.current,isVisible:()=>f.flags.foreground!==false});let closed=0;
 const ui=listingInterviewHost({model,onClose:()=>closed++},{factory:createDisclosureWorkspaceScreen});await ui.flush();return{...f,model,ui,closed:()=>closed};}
const layout=ui=>ui.nodes.find(node=>typeof node.props.onLayout==='function');
test('history search uses white stable field and retained recovery blocks another new draft until viewed',async()=>{const f=await fixture(),ui=f.ui;assert.match(ui.text,/Seller disclosures/);assert.equal(ui.button('New disclosure').props.disabled,true);const key=ui.input('Search loaded disclosures').key;
 for(const value of ['Q','QA','José']){ui.input('Search loaded disclosures').props.onChangeText(value);ui.render();assert.equal(ui.input('Search loaded disclosures').key,key);assert.equal(ui.input('Search loaded disclosures').props.value,value);assert.equal(ui.input('Search loaded disclosures').props.style.color,'#ffffff');}
 assert.equal(f.creates(),1);assert.equal(f.removes.length,0);ui.unmount();});
test('saved content displays complete answers; only layout of matching owned saved view clears reference',async()=>{const f=await fixture(),ui=f.ui;await ui.button('Open last saved disclosure').props.onPress();ui.render();assert.match(ui.text,/Saved QA detail — 李/);assert.match(ui.text,/Seller review, document review and signatures are separate/);assert.equal(f.values.size,1);layout(ui).props.onLayout();await ui.flush();assert.equal(f.values.size,0);assert.equal(f.removes.length,1);layout(ui).props.onLayout();await ui.flush();assert.equal(f.removes.length,1);await ui.button('Back to disclosures').props.onPress();ui.render();assert.equal(ui.button('New disclosure').props.disabled,false);ui.unmount();});
test('stale version offers explicit reopen and never clears or silently replaces entered/saved answers',async()=>{const f=await fixture(),ui=f.ui;await ui.button('Open last saved disclosure').props.onPress();ui.render();f.records.get(id).version='2026-12-09T22:00:00Z';f.records.get(id).intake.responseData.notes='Updated QA detail';layout(ui).props.onLayout();await ui.flush();assert.match(ui.text,/Saved QA detail/);assert.equal(f.values.size,1);assert.ok(ui.button('Reopen latest disclosure'));await ui.button('Reopen latest disclosure').props.onPress();ui.render();assert.match(ui.text,/Updated QA detail/);layout(ui).props.onLayout();await ui.flush();assert.equal(f.values.size,0);ui.unmount();});
test('background and stale-account layout callbacks cannot clear a stored reference',async()=>{const f=await fixture(),ui=f.ui;await ui.button('Open last saved disclosure').props.onPress();ui.render();f.flags.foreground=false;layout(ui).props.onLayout();await ui.flush();assert.equal(f.values.size,1);f.flags.current=false;layout(ui).props.onLayout();await ui.flush();assert.equal(f.values.size,1);assert.equal(ui.tree,null);ui.unmount();});
test('empty history opens the actual disclosure interview with save/recovery bindings and no browser action',async()=>{const f=await fixture(false),ui=f.ui;assert.match(ui.text,/No saved disclosures yet/);await ui.button('New disclosure').props.onPress();ui.render();assert.equal(typeof ui.tree.type,'function');assert.equal(ui.tree.props.model.formCode,'TREC-55-1');assert.equal(typeof ui.tree.props.onSave,'function');assert.equal(typeof ui.tree.props.onRecover,'function');assert.equal(ui.tree.props.savedActionLabel,'Open saved disclosure');assert.equal(f.creates(),0);ui.unmount();});

test('actual child interview saves through workspace/runtime/SDK and opens full saved answers before UUID retirement',async()=>{
 const f=await fixture(false),ui=f.ui;await ui.button('New disclosure').props.onPress();ui.render();const props=ui.tree.props;
 const child=listingInterviewHost(props,{factory:createDisclosureInterviewScreen});child.input('Property address').props.onChangeText('5 Fictional QA Road');child.input('Seller 1 full name').props.onChangeText('New QA Seller');child.render();
 for(let i=0;i<40&&child.button('Continue');i++){child.button('Continue').props.onPress();child.render();}
 await child.button('Save disclosure draft').props.onPress();child.render();assert.equal(f.creates(),1);assert.equal(f.values.size,1);
 await child.button('Open saved disclosure').props.onPress();ui.render();assert.match(ui.text,/5 Fictional QA Road/);assert.match(ui.text,/New QA Seller/);assert.equal(f.values.size,1);
 layout(ui).props.onLayout();await ui.flush();assert.equal(f.values.size,0);assert.equal(f.removes.length,1);child.unmount();ui.unmount();
});

test('saved disclosure opens hydrated edit and actual child updates the same ID without another create',async()=>{
 const f=await fixture(),ui=f.ui;await ui.button('Open last saved disclosure').props.onPress();ui.render();
 assert.match(ui.text,/review the disclosure again/);await ui.button('Edit disclosure answers').props.onPress();ui.render();const props=ui.tree.props;
 assert.equal(props.savedActionLabel,'Open latest saved disclosure');const child=listingInterviewHost(props,{factory:createDisclosureInterviewScreen});
 assert.equal(child.input('Property address').props.value,'2 Fictional QA Road');child.input('Property address').props.onChangeText('8 Updated QA Road');child.render();
 for(let i=0;i<40&&child.button('Continue');i++){child.button('Continue').props.onPress();child.render();}
 await child.button('Save disclosure draft').props.onPress();child.render();assert.equal(f.creates(),1);assert.equal(f.calls.filter(body=>body?.action==='update_native_disclosure_draft').length,1);
 await child.button('Open latest saved disclosure').props.onPress();ui.render();assert.match(ui.text,/8 Updated QA Road/);assert.match(ui.text,/Saved QA detail — 李/);assert.equal(f.records.get(id).intake.propertyAddress,'8 Updated QA Road');child.unmount();ui.unmount();
});
test('conflicting edit shows entered answers and read-only recovery does not claim they were saved',async()=>{
 const f=await fixture(),ui=f.ui;await ui.button('Open last saved disclosure').props.onPress();ui.render();await ui.button('Edit disclosure answers').props.onPress();ui.render();
 const child=listingInterviewHost(ui.tree.props,{factory:createDisclosureInterviewScreen});child.input('Property address').props.onChangeText('9 Unsaved QA Road');child.render();
 for(let i=0;i<40&&child.button('Continue');i++){child.button('Continue').props.onPress();child.render();}f.flags.editRace=true;
 await child.button('Save disclosure draft').props.onPress();child.render();assert.match(child.text,/changed while you were editing/);assert.match(child.text,/9 Unsaved QA Road/);
 const check=child.nodes.find(node=>node.type==='Pressable'&&/Check.*sav|Check.*document|Check.*reference/i.test(node.props.accessibilityLabel));assert.ok(check);
 await check.props.onPress();child.render();assert.match(child.text,/attempted changes were not confirmed/);assert.equal(f.calls.filter(body=>body?.action==='update_native_disclosure_draft').length,1);child.unmount();ui.unmount();
});
test('signed saved disclosure has no edit action',async()=>{
 const f=await fixture(),ui=f.ui;f.records.get(id).status='signed';f.records.get(id).editable=false;
 await ui.button('Open last saved disclosure').props.onPress();ui.render();assert.equal(ui.button('Edit disclosure answers'),undefined);assert.match(ui.text,/Read-only/);ui.unmount();
});
