import test from 'node:test';
import assert from 'node:assert/strict';
import {disclosureRuntimeFixture,owner,id,waterId} from './helpers/disclosure-runtime-fixture.mjs';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureEditModel} from '../src/disclosure/disclosure-edit-model.mjs';
import {updateDisclosureDraft} from '../src/api/disclosure-drafts.mjs';
async function fixture(){const f=disclosureRuntimeFixture();const{s,model}=await f.open();model.set('seller.notes','Original QA notes');await s.save(model.collect());s.dispose();
  const m=createDisclosureWorkspace({runtime:f.runtime,userId:owner,isCurrent:()=>f.flags.current,isVisible:()=>true});await m.load();await m.open(id);return {...f,m};}
const updates=f=>f.calls.filter(body=>body?.action==='update_native_disclosure_draft');
test('existing-ID editing preserves source, listing, legacy values and reviewed draft policy without a new create',async()=>{
 const f=await fixture(),row=f.records.get(id);row.intake.responseData.item_legacy=['A','B'];row.intake.responseData.question_legacy=false;row.intake.responseData.range=['Y'];
 await f.m.edit();const edit=f.m.getSnapshot().interview;
 assert.match(edit.introduction,/review.*again/);assert.match(edit.getFields().find(field=>field.name==='seller.range').help,/Previously saved answer: Y/);
 edit.set('seller.notes','Changed QA café 李');const result=await f.m.save(edit.collect());
 assert.equal(result.draft.id,id);assert.equal(f.creates(),1);assert.equal(updates(f).length,1);assert.equal(updates(f)[0].expectedVersion,'2026-12-09T20:00:00Z');
 assert.deepEqual(result.draft.intake.responseData.range,['Y']);assert.deepEqual(result.draft.intake.responseData.item_legacy,['A','B']);assert.equal(result.draft.intake.responseData.question_legacy,false);
 await f.m.openSaved(result);assert.ok(f.m.savedSections().some(s=>s.rows.some(r=>r[1]==='Changed QA café 李')));await f.m.edit();assert.equal(f.m.getSnapshot().route,'interview');f.m.dispose();
});
test('explicitly cleared canonical legacy value is removed while unrelated saved information remains',async()=>{
 const f=await fixture(),row=f.records.get(id);row.intake.responseData.range=['Y'];row.intake.responseData.item_legacy=['A'];
 const edit=createDisclosureEditModel({draft:row,userId:owner});edit.set('seller.range','');const answers=edit.collect();
 assert.equal(Object.hasOwn(answers.responseData,'range'),false);assert.deepEqual(answers.responseData.item_legacy,['A']);f.m.dispose();
});
test('water answers hydrate and fixed source selection cannot silently remove an attached disclosure',async()=>{
 const f=await fixture(),row=f.records.get(id);row.intake.waterSourceId=waterId;row.waterSourceRevision='qa-water';row.intake.waterRightsData={well_ownership:'other',well_description:'Original well',question_legacy:true};
 const edit=createDisclosureEditModel({draft:row,userId:owner});assert.equal(edit.getValues()['water.well_description'],'Original well');
 assert.equal(edit.getFields().some(field=>field.name==='includeWaterRights'),false);assert.throws(()=>edit.set('includeWaterRights',false));
 edit.set('water.well_description','Updated well');assert.deepEqual(edit.collect().waterRightsData,{well_ownership:'other',well_description:'Updated well',question_legacy:true});f.m.dispose();
});
test('conflicting save retains entered answers, cannot automatically retry, and recovery labels the old copy unconfirmed',async()=>{
 const f=await fixture();await f.m.edit();const edit=f.m.getSnapshot().interview;edit.set('seller.notes','Unsaved entered facts');f.flags.editRace=true;
 await assert.rejects(f.m.save(edit.collect()),{code:'disclosure_edit_conflict'});assert.equal(edit.getValues()['seller.notes'],'Unsaved entered facts');
 await assert.rejects(f.m.save(edit.collect()),{code:'disclosure_edit_reopen'});assert.equal(updates(f).length,1);
 const result=await f.m.recoverInterview();assert.equal(result.saveConfirmed,false);assert.equal(result.draft.intake.responseData.notes,'Original QA notes');assert.equal(updates(f).length,1);f.m.dispose();
});
test('lost successful update recovers same saved ID without another update or create',async()=>{
 const f=await fixture();await f.m.edit();const edit=f.m.getSnapshot().interview;edit.set('seller.notes','Saved despite lost response');f.flags.lostEdit=true;
 await assert.rejects(f.m.save(edit.collect()),{code:'disclosure_unconfirmed'});const result=await f.m.recoverInterview();
 assert.equal(result.draft.id,id);assert.equal(result.draft.intake.responseData.notes,'Saved despite lost response');assert.equal(result.saveConfirmed,false);
 assert.equal(updates(f).length,1);assert.equal(f.creates(),1);f.m.dispose();
});
test('readonly or newly signed draft is refused on fresh reopen before an edit can start',async()=>{
 const f=await fixture();f.records.get(id).editable=false;f.records.get(id).status='signed';assert.equal(await f.m.edit(),false);assert.equal(f.m.getSnapshot().route,'saved');assert.equal(updates(f).length,0);f.m.dispose();
});
test('SDK rejects changed identities and stale success versions and preserves account isolation',async()=>{
 const f=await fixture(),row=f.records.get(id),intake=structuredClone(row.intake);intake.disclosureSourceId=waterId;
 await assert.rejects(updateDisclosureDraft(f.client,owner,row,intake,f.config.apiOptions));assert.equal(updates(f).length,0);
 const options={...f.config.apiOptions,fetchImpl:async()=>Response.json({nativeDisclosureDraftVersion:1,workflowActivated:false,draft:row})};
 await assert.rejects(updateDisclosureDraft(f.client,owner,row,row.intake,options),{code:'disclosure_unconfirmed'});
 f.flags.current=false;await assert.rejects(updateDisclosureDraft(f.client,owner,row,row.intake,{...f.config.apiOptions,isCurrent:()=>false}),{code:'account_changed'});f.m.dispose();
});
