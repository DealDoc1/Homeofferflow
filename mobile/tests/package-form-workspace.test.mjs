import test from 'node:test';
import assert from 'node:assert/strict';
import {packageFormFixture, interviewValues} from './helpers/package-form-fixture.mjs';
import {packageFormWorkspaceHost} from './helpers/package-form-workspace-host.mjs';
import {representationWorkspaceHost} from './helpers/representation-workspace-host.mjs';
import {createListingWorkspace} from '../src/listing/listing-workspace.mjs';
import {packagePreparationFixture} from './helpers/native-package-preparation-fixture.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
import {createRepresentationInterviewScreen} from '../src/representation/representation-interview-screen.mjs';
import {listingValues} from './helpers/listing-save-fixture.mjs';
const flush = async ui => {for (let i = 0; i < 5; i++) await ui.flush(); return ui;};

test('selected representation automatically enters actual native interview, saves and returns to the living package without sending', async () => {
  const f = packageFormFixture(), parent = packageFormWorkspaceHost(f), model = parent.model; await model.load();
  assert.equal(parent.preparation().props.ownsModel, false);
  await model.prepare('TXR-1507', parent.preparation().props.onPrepare); parent.render();
  const props = parent.form().props; assert.equal(props.initialFormCode, 'TXR-1507');
  const child = representationWorkspaceHost(props); await flush(child); const interview = child.interview(); assert.ok(interview);
  assert.equal(interview.props.model.getValues().clientOne, 'QA Client 李');
  for (const [key, value] of Object.entries(interviewValues)) if (!['clientOne','clientTwo'].includes(key) && Object.hasOwn(interview.props.model.getValues(), key)) interview.props.model.set(key, value);
  const form = listingInterviewHost(interview.props, {factory:createRepresentationInterviewScreen});
  for(let i=0;i<10&&form.button('Continue');i++){form.button('Continue').props.onPress();form.render();}
  assert.ok(form.button('Save agreement draft')); await form.button('Save agreement draft').props.onPress(); form.render();
  assert.equal(form.button('Review saved agreement'),undefined); assert.ok(form.button('Return to document package'));
  await form.button('Return to document package').props.onPress(); parent.render();
  assert.ok(parent.preparation()); assert.equal(model.isCurrent(), true); assert.equal(f.rep.records.size, 1); assert.equal(f.rep.values.size, 1);
  assert.match(parent.preparation().props.notice, /saved form is available/); assert.equal(f.rep.events.filter(row => row.body && /send|signing/.test(row.body.action)).length, 0);
  form.unmount(); child.unmount(); parent.unmount();
});

test('reopening the form recovers its existing native save instead of creating another; signed recovery has no standalone delivery screen', async () => {
  const f = packageFormFixture(); const first = await f.open(), s = first.session; await s.loadSources(); await s.recover('TXR-1507');
  const m = s.createInterview('TXR-1507'); for (const [key,value] of Object.entries(interviewValues)) if (Object.hasOwn(m.getValues(),key)) m.set(key,value);
  const saved = await s.save(m.collect()); first.dispose(); f.rep.records.get(saved.agreement.id).signwell_document_id = 'fictional-tracked';
  const parent = packageFormWorkspaceHost(f); await parent.model.load(); await parent.model.prepare('TXR-1507', parent.preparation().props.onPrepare); parent.render();
  const child = representationWorkspaceHost(parent.form().props); await flush(child); assert.equal(child.interview(), undefined); assert.match(child.text, /recovered/);
  await child.button('Return to document package').props.onPress(); await flush(child); parent.render();
  assert.ok(parent.preparation()); assert.match(parent.preparation().props.notice, /existing signing request/); assert.equal(f.rep.records.size, 1); assert.equal(f.rep.values.size, 1);
  assert.equal(child.nodes.some(row => row.type === 'DeliveryReviewScreen'), false); child.unmount(); parent.unmount();
});

test('sale/lease routes use their selected native listing interview and Back returns to the same package', async () => {
  for (const code of ['TXR-1101','TXR-1102']) {
    const f = packageFormFixture(code), parent = packageFormWorkspaceHost(f); await parent.model.load();
    await parent.model.prepare(code,parent.preparation().props.onPrepare); parent.render(); assert.equal(parent.form().type,'ListingWorkspace');
    const child = representationWorkspaceHost(parent.form().props,{factory:createListingWorkspace}); await flush(child);
    assert.equal(child.interview().props.model.formCode,code); assert.equal(child.interview().props.model.getValues().property_address,'2 Fictional QA Road');
    child.interview().props.onClose(); parent.render(); assert.ok(parent.preparation()); assert.equal(parent.model.isCurrent(),true);
    assert.equal(f.listing.rows.size,0); child.unmount(); parent.unmount();
  }
});

test('actual listing interview Prepare then Return preserves the package and never enters separate signing',async()=>{
  const f=packageFormFixture('TXR-1102'),parent=packageFormWorkspaceHost(f);await parent.model.load();
  await parent.model.prepare('TXR-1102',parent.preparation().props.onPrepare);parent.render();
  const child=representationWorkspaceHost(parent.form().props,{factory:createListingWorkspace});await flush(child);
  const props=child.interview().props,m=props.model;
  for(const [key,value] of Object.entries(listingValues['TXR-1102']))if(!['landlord_one','property_address'].includes(key))m.set(key,value);
  const form=listingInterviewHost(props);for(let i=0;i<20&&form.button('Continue');i++){form.button('Continue').props.onPress();form.render();}
  assert.ok(form.button('Prepare agreement'));await form.button('Prepare agreement').props.onPress();form.render();
  assert.equal(form.button('Review saved listing'),undefined);assert.ok(form.button('Return to document package'));
  await form.button('Return to document package').props.onPress();parent.render();
  assert.ok(parent.preparation());assert.equal(parent.model.isCurrent(),true);assert.equal(f.listing.rows.size,1);assert.equal(f.listing.values.size,1);
  assert.equal(f.listing.requests.filter(row=>row.body&&/send|signing/.test(row.body.action)).length,0);
  form.unmount();child.unmount();parent.unmount();
});

test('preparation screen child unmount preserves a parent-owned model; normal standalone screen still owns cleanup', async () => {
  const f = await packagePreparationFixture(), ui = f.host({ownsModel:false}); await ui.flush(); ui.unmount(); await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.model.isCurrent(),true); f.model.dispose();
});

test('stale form navigation and parent account changes cannot reopen or expose package clients', async () => {
  const f = packageFormFixture(), parent = packageFormWorkspaceHost(f); await parent.model.load(); const stale = parent.preparation().props.onPrepare;
  f.flags.current=false; await assert.rejects(stale({package:f.saved,documentCode:'TXR-1507'})); parent.render(); assert.equal(parent.tree,null);
  assert.equal(f.rep.records.size,0); parent.unmount(); await new Promise(resolve=>setImmediate(resolve)); assert.equal(parent.model.getSnapshot().package,null);
});

test('a form open interrupted by account change cannot install a late child session',async()=>{
  const f=packageFormFixture(),parent=packageFormWorkspaceHost(f);await parent.model.load();
  const work=parent.model.prepare('TXR-1507',parent.preparation().props.onPrepare);f.flags.current=false;
  assert.equal(await work,false);parent.render();assert.equal(parent.form(),undefined);assert.equal(parent.tree,null);
  assert.equal(f.rep.records.size,0);parent.unmount();
});
