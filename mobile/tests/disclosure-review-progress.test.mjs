import test from 'node:test';
import assert from 'node:assert/strict';
import {loadDisclosureReviewProgress} from '../src/api/disclosure-drafts.mjs';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureWorkspaceScreen} from '../src/disclosure/disclosure-workspace-screen.mjs';
import {disclosureRuntimeFixture,owner,id} from './helpers/disclosure-runtime-fixture.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
async function fixture(){
 const f=disclosureRuntimeFixture(),seed=await f.open();await seed.s.save(seed.model.collect());seed.s.dispose();const original=f.config.apiOptions.fetchImpl,calls=[],flags={state:'verified',fail:false};
 f.config.apiOptions.fetchImpl=async(url,init)=>{
  const body=init.body?JSON.parse(init.body):null;if(body?.action!=='get_native_disclosure_review_progress')return original(url,init);
  calls.push(body);if(flags.wait)await flags.wait;if(flags.fail)return Response.json({error:'PRIVATE'},{status:503});
  const draft=f.records.get(id);const value={nativeDisclosureReviewVersion:1,draftId:id,userId:owner,expectedVersion:draft.version,sellers:draft.intake.sellerNames.map((name,index)=>({index:index+1,name,state:flags.state})),allSellersReviewed:flags.state==='complete'};
  flags.change?.(value);return Response.json(value);
 };
 const model=createDisclosureWorkspace({runtime:f.runtime,userId:owner,isCurrent:()=>f.flags.current,isVisible:()=>true}),ui=listingInterviewHost({model,onClose(){}},{factory:createDisclosureWorkspaceScreen});await ui.flush();await ui.button('Open last saved disclosure').props.onPress();ui.render();return{...f,model,ui,reviewCalls:calls,reviewFlags:flags};
}
test('actual saved workspace reads current per-seller review through runtime/SDK only on explicit check',async()=>{
 const f=await fixture();assert.equal(f.reviewCalls.length,0);await f.ui.button('Check seller review progress').props.onPress();f.ui.render();assert.match(f.ui.text,/Identity verified; review confirmation needed/);assert.doesNotMatch(f.ui.text,/All sellers reviewed/);
 assert.deepEqual(f.reviewCalls[0],{action:'get_native_disclosure_review_progress',nativeDisclosureReviewVersion:1,draftId:id,expectedVersion:f.records.get(id).version});
 f.reviewFlags.state='complete';await f.ui.button('Check seller review progress').props.onPress();f.ui.render();assert.match(f.ui.text,/All sellers reviewed these saved answers/);assert.equal(f.creates(),1);assert.equal(f.calls.some(b=>/send|attest/.test(b?.action||'')),false);f.ui.unmount();
});
test('stale version, wrong seller, inconsistent completion and unexpected private fields cannot become review progress',async()=>{
 for(const change of [v=>v.expectedVersion='2020-01-01T00:00:00Z',v=>v.sellers[0].name='Wrong seller',v=>v.allSellersReviewed=true,v=>v.sellers[0].state='unknown',v=>v.token='PRIVATE']){
  const f=await fixture();f.reviewFlags.change=change;await assert.rejects(loadDisclosureReviewProgress(f.client,owner,f.records.get(id),f.config.apiOptions));assert.equal(f.creates(),1);f.ui.unmount();
 }
});
test('failed refresh removes old complete progress and leaves saved answers available',async()=>{
 const f=await fixture();f.reviewFlags.state='complete';await f.ui.button('Check seller review progress').props.onPress();f.ui.render();assert.match(f.ui.text,/All sellers reviewed/);
 f.reviewFlags.fail=true;await f.ui.button('Check seller review progress').props.onPress();f.ui.render();assert.doesNotMatch(f.ui.text,/All sellers reviewed|PRIVATE/);assert.match(f.ui.text,/Seller review progress could not be confirmed/);assert.match(f.ui.text,/2 Fictional QA Road/);assert.equal(f.ui.button('Check seller review progress').props.disabled,false);f.ui.unmount();
});
test('pending review read blocks duplicate checks and late account result cannot expose progress',async()=>{
 const f=await fixture();let release;f.reviewFlags.wait=new Promise(r=>release=r);const work=f.ui.button('Check seller review progress').props.onPress();await f.ui.flush();await f.ui.button('Check seller review progress').props.onPress();assert.equal(f.reviewCalls.length,1);assert.equal(f.ui.button('Edit disclosure answers').props.disabled,true);
 f.flags.current=false;release();await work;f.ui.render();assert.equal(f.ui.tree,null);f.ui.unmount();
});
test('reopening a changed saved record clears old completion and requires a fresh explicit check',async()=>{
 const f=await fixture();f.reviewFlags.state='complete';await f.ui.button('Check seller review progress').props.onPress();f.ui.render();
 f.records.get(id).version='2026-12-10T09:00:00Z';await f.model.reloadSaved();f.ui.render();assert.doesNotMatch(f.ui.text,/All sellers reviewed/);assert.equal(f.reviewCalls.length,1);f.ui.unmount();
});
