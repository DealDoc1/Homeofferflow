import test from 'node:test';
import assert from 'node:assert/strict';
import {sendDisclosureReviewRequests} from '../src/api/disclosure-drafts.mjs';
import {createDisclosureWorkspace} from '../src/disclosure/disclosure-workspace.mjs';
import {createDisclosureWorkspaceScreen} from '../src/disclosure/disclosure-workspace-screen.mjs';
import {disclosureRuntimeFixture,owner,id} from './helpers/disclosure-runtime-fixture.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';

async function fixture(two=false){
 const f=disclosureRuntimeFixture(),seed=await f.open();if(two)seed.model.set('sellerTwo','QA Seller Two');await seed.s.save(seed.model.collect());seed.s.dispose();
 const original=f.config.apiOptions.fetchImpl,invites=[],flags={state:'not_requested'};
 f.config.apiOptions.fetchImpl=async(url,init)=>{
  const body=init.body?JSON.parse(init.body):null,draft=f.records.get(id);
  if(body?.action==='get_native_disclosure_review_progress')return Response.json({nativeDisclosureReviewVersion:1,draftId:id,userId:owner,expectedVersion:draft.version,
   sellers:draft.intake.sellerNames.map((name,index)=>({index:index+1,name,state:flags.state})),allSellersReviewed:flags.state==='complete'});
  if(body?.action!=='send_native_disclosure_review_requests')return original(url,init);
  invites.push(body);if(flags.wait)await flags.wait;if(flags.lost)throw Error('PRIVATE response lost');
  if(flags.reject)return Response.json({error:'PRIVATE provider text'},{status:503});
  const value={nativeDisclosureInvitationVersion:1,draftId:id,userId:owner,expectedVersion:draft.version,recipientCount:draft.intake.sellerNames.length,deliveryAccepted:true};
  flags.alter?.(value);return Response.json(value);
 };
 const mount=async()=>{
  const model=createDisclosureWorkspace({runtime:f.runtime,userId:owner,isCurrent:()=>f.flags.current,isVisible:()=>true});
  const ui=listingInterviewHost({model,onClose(){}},{factory:createDisclosureWorkspaceScreen});await ui.flush();await ui.button('Open last saved disclosure').props.onPress();ui.render();return{model,ui};
 };
 return{...f,invites,inviteFlags:flags,mount,...await mount()};
}
async function prepare(f){await f.ui.button('Request seller review').props.onPress();f.ui.render();
 f.records.get(id).intake.sellerNames.forEach((name,index)=>{f.ui.input(`Review email for ${name}`).props.onChangeText(`QA${index+1}@EXAMPLE.TEST`);f.ui.render();});
 await f.ui.button('Review seller recipients').props.onPress();f.ui.render();}

test('actual workspace previews named recipients and sends only on explicit confirmation',async()=>{
 const f=await fixture(true);assert.equal(f.invites.length,0);await prepare(f);assert.equal(f.invites.length,0);
 assert.match(f.ui.text,/qa1@example.test/);assert.match(f.ui.text,/qa2@example.test/);assert.match(f.ui.text,/No signature request is sent/);
 await f.ui.button('Send seller review requests').props.onPress();f.ui.render();assert.equal(f.invites.length,1);
 assert.deepEqual(f.invites[0],{action:'send_native_disclosure_review_requests',nativeDisclosureInvitationVersion:1,draftId:id,expectedVersion:f.records.get(id).version,sellerEmails:['qa1@example.test','qa2@example.test']});
 assert.match(f.ui.text,/accepted for email delivery to 2 sellers/);assert.doesNotMatch(f.ui.text,/Email delivered|signatures complete/);
 const markers=f.writes.filter(row=>row.key.startsWith('hof.disclosure-review.'));assert.equal(markers.length,1);
 assert.deepEqual(JSON.parse(markers[0].value),{version:f.records.get(id).version,attempted:true});assert.doesNotMatch(markers[0].value,/@|José/);
 assert.equal(f.ui.button('Send seller review requests'),undefined);assert.equal(f.creates(),1);f.ui.unmount();
});
test('invalid and duplicate emails cannot reach confirmation or network send',async()=>{
 const f=await fixture(true);await f.ui.button('Request seller review').props.onPress();f.ui.render();
 await f.ui.button('Review seller recipients').props.onPress();f.ui.render();assert.equal(f.ui.button('Send seller review requests'),undefined);
 for(const name of f.records.get(id).intake.sellerNames){f.ui.input(`Review email for ${name}`).props.onChangeText('same@example.test');f.ui.render();}
 await f.ui.button('Review seller recipients').props.onPress();f.ui.render();assert.match(f.ui.text,/different valid email/);assert.equal(f.invites.length,0);f.ui.unmount();
});
test('cancelled recipient confirmation sends nothing and permits a fresh deliberate preparation',async()=>{
 const f=await fixture();await prepare(f);await f.ui.button('Cancel review request').props.onPress();f.ui.render();
 assert.equal(f.invites.length,0);assert.ok(f.ui.button('Request seller review'));assert.equal(f.writes.some(row=>row.key.startsWith('hof.disclosure-review.')),false);f.ui.unmount();
});
test('lost response persists one attempt across reopen and new session without another send',async()=>{
 const f=await fixture();await prepare(f);f.inviteFlags.lost=true;await f.ui.button('Send seller review requests').props.onPress();f.ui.render();
 assert.match(f.ui.text,/outcome could not be confirmed/);assert.doesNotMatch(f.ui.text,/PRIVATE/);assert.equal(f.invites.length,1);
 await f.model.reloadSaved();f.ui.render();await f.ui.button('Request seller review').props.onPress();f.ui.render();assert.match(f.ui.text,/already exists or was attempted/);assert.equal(f.ui.button('Send seller review requests'),undefined);f.ui.unmount();
 const next=await f.mount();await next.ui.button('Request seller review').props.onPress();next.ui.render();assert.equal(next.ui.button('Review seller recipients'),undefined);assert.equal(f.invites.length,1);next.ui.unmount();
});
test('current pending viewed verified or completed review never offers an initial replacement',async()=>{
 for(const state of ['awaiting_review','viewed','verified','complete']){const f=await fixture();f.inviteFlags.state=state;await f.ui.button('Request seller review').props.onPress();f.ui.render();assert.match(f.ui.text,/already exists or was attempted/);assert.equal(f.ui.button('Review seller recipients'),undefined);assert.equal(f.invites.length,0);f.ui.unmount();}
});
test('changed draft between confirmation and send never makes an invitation request',async()=>{
 const f=await fixture();await prepare(f);f.records.get(id).version='2026-12-11T00:00:00Z';await f.ui.button('Send seller review requests').props.onPress();f.ui.render();assert.equal(f.invites.length,0);assert.match(f.ui.text,/outcome could not be confirmed/);f.ui.unmount();
});
test('missing failed or wrong storage readback prevents send and reveals no private errors',async()=>{
 for(const field of ['storageFail','wrongStored']){const f=await fixture();await prepare(f);f.flags[field]=true;await f.ui.button('Send seller review requests').props.onPress();f.ui.render();assert.equal(f.invites.length,0);assert.doesNotMatch(f.ui.text,/PRIVATE/);assert.match(f.ui.text,/could not confirm the earlier review request/);f.ui.unmount();}
});
test('double tap is single flight and account change hides late receipt',async()=>{
 const f=await fixture();await prepare(f);let release;f.inviteFlags.wait=new Promise(r=>release=r);const button=f.ui.button('Send seller review requests'),work=button.props.onPress();await f.ui.flush();await button.props.onPress();assert.equal(f.invites.length,1);assert.equal(f.ui.button('Edit disclosure answers').props.disabled,true);
 f.flags.current=false;release();await work;f.ui.render();assert.equal(f.ui.tree,null);assert.equal(f.invites.length,1);f.ui.unmount();
});
test('SDK rejects mismatched or private-bearing server receipts after one request',async()=>{
 for(const alter of [v=>v.userId=id,v=>v.expectedVersion='wrong',v=>v.deliveryAccepted=false,v=>v.recipientCount=2,v=>v.token='PRIVATE']){
  const f=await fixture();f.inviteFlags.alter=alter;await assert.rejects(sendDisclosureReviewRequests(f.client,owner,f.records.get(id),['qa@example.test'],{...f.config.apiOptions,beforeSend:async()=>{}}),/outcome could not be confirmed/);assert.equal(f.invites.length,1);f.ui.unmount();
 }
});
test('signed disclosures never expose invite controls',async()=>{
 const f=await fixture();f.records.get(id).status='signed';f.records.get(id).editable=false;await f.model.reloadSaved();f.ui.render();assert.equal(f.ui.button('Request seller review'),undefined);assert.equal(f.invites.length,0);f.ui.unmount();
});

test('post-send source/version change cannot claim current-answer delivery or permit another send',async()=>{
 const f=await fixture();await prepare(f);f.inviteFlags.alter=()=>{f.records.get(id).version='2026-12-11T00:00:00Z';};
 await f.ui.button('Send seller review requests').props.onPress();f.ui.render();assert.equal(f.invites.length,1);assert.doesNotMatch(f.ui.text,/accepted for email delivery/);assert.match(f.ui.text,/outcome could not be confirmed/);f.ui.unmount();
});
test('leaving recipient entry clears transient email addresses without persisting them',async()=>{
 const f=await fixture();await prepare(f);await f.model.backToHistory();assert.equal(f.model.getSnapshot().reviewInvitation,null);assert.equal(f.invites.length,0);assert.equal(f.writes.some(row=>row.value.includes('example.test')),false);f.ui.unmount();
});

test('one shared deadline retains uncertainty and ignores a late successful provider reply',async()=>{
 const f=await fixture();await prepare(f);let release;f.inviteFlags.wait=new Promise(r=>release=r);f.config.apiOptions.timeoutMs=25;
 await f.ui.button('Send seller review requests').props.onPress();f.ui.render();assert.equal(f.invites.length,1);assert.match(f.ui.text,/outcome could not be confirmed/);assert.equal(f.ui.button('Send seller review requests'),undefined);
 release();await f.ui.flush();assert.doesNotMatch(f.ui.text,/accepted for email delivery/);assert.equal(f.invites.length,1);f.ui.unmount();
});
