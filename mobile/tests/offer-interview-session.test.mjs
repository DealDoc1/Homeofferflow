import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfferInterviewSession} from '../src/interview/offer-interview-session.mjs';
const user='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',newId='33333333-3333-4333-8333-333333333333',key=`hof.offer-create.${user}`;
const data={buyer1:'QA Buyer',price:100000},version='2026-12-08T12:00:00Z';
const source={id,sourceId:id,role:'agent',version,prepared:false,data};
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(overrides={}){const values=new Map(),loads=[],saves=[];const options={userId:user,storage:{getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{values.set(key,value);},removeItem:async key=>{values.delete(key);}},createRequestId:()=>newId,loadOffer:async(...args)=>{loads.push(args);return {...source,id:args[1],sourceId:args[1]};},saveOffer:async(uid,body,guards)=>{saves.push({uid,body,guards});return {id:body.offerId||body.clientRequestId,last_updated:`2026-12-08T12:${String(saves.length).padStart(2,'0')}:00Z`};},...overrides};return {options,values,loads,saves,session:()=>createOfferInterviewSession(options)};}
test('new interview checks durable recovery first and transitions create to versioned updates',async()=>{
 const f=fixture(),session=f.session();assert.deepEqual((await session.open()).data,{userType:'agent'});assert.equal(f.loads.length,0);await session.save({data});assert.equal(f.saves[0].body.clientRequestId,newId);assert.equal(f.values.size,0);await session.save({data:{...data,price:200000}});assert.equal(f.saves[1].body.offerId,newId);assert.equal(f.saves[1].body.expectedLastUpdated,'2026-12-08T12:01:00Z');assert.equal(f.saves[1].body.clientRequestId,undefined);assert.equal(session.getSnapshot().version,'2026-12-08T12:02:00Z');
});
test('editing hydrates owned source and preserves optimistic version across retries',async()=>{
 const f=fixture({mode:'edit',offerId:id}),session=f.session();await session.open();assert.equal(f.loads[0][2].mode,'inspect');await session.save({data});await session.save({data});assert.deepEqual(f.saves.map(x=>x.body.expectedLastUpdated),[version,'2026-12-08T12:01:00Z']);
});
test('terms reuse loads canonical allowed terms as a new offer rather than overwriting its source',async()=>{
 const f=fixture({mode:'terms',offerId:id});f.options.loadOffer=async(_uid,offerId,options)=>{assert.equal(options.mode,'terms');return {...source,id:null,sourceId:offerId,version:null,data:{userType:'agent',financing:'cash'}};};const session=f.session();assert.equal((await session.open()).sourceId,id);await session.save({data:{...data,financing:'cash'}});assert.equal(f.saves[0].body.offerId,undefined);assert.equal(f.saves[0].body.clientRequestId,newId);
});
test('a saved pending create takes priority over new or terms entry and requires visible acknowledgement',async()=>{
 for(const mode of ['new','terms']){const f=fixture({mode,offerId:mode==='terms'?id:null});f.values.set(key,newId);const session=f.session(),loaded=await session.open();assert.equal(loaded.recovered,true);assert.equal(loaded.id,newId);assert.equal(f.loads.length,1);await assert.rejects(session.save({data}),{code:'draft_recovery_pending'});assert.equal(f.saves.length,0);await session.acknowledgeRecovery();assert.equal(f.values.size,0);await session.save({data});assert.equal(f.saves[0].body.offerId,newId);assert.equal(session.getSnapshot().recovered,false);}
});
test('definitive absence keeps create UUID and does not silently replace a timed-out request',async()=>{
 const f=fixture();f.values.set(key,newId);f.options.loadOffer=async()=>{throw Object.assign(Error(),{code:'offer_unavailable'});};const session=f.session();await session.open();assert.equal(f.values.get(key),newId);await session.save({data});assert.equal(f.saves[0].body.clientRequestId,newId);
});
test('uncertain create retains identity and source remains new until a confirmed result',async()=>{
 const f=fixture();let attempt=0;const save=f.options.saveOffer;f.options.saveOffer=async(...args)=>{if(!attempt++)throw Error('offline');return save(...args);};const session=f.session();await session.open();await assert.rejects(session.save({data}));assert.equal(session.getSnapshot().id,null);assert.equal(f.values.get(key),newId);await session.save({data});assert.equal(session.getSnapshot().id,newId);
});
test('failed or wrong update receipt never advances the source version',async()=>{
 const bad=fixture({mode:'edit',offerId:id,saveOffer:async()=>({id:newId,last_updated:'new'})}),other=bad.session();await other.open();await assert.rejects(other.save({data}),{code:'draft_save_unconfirmed'});assert.equal(other.getSnapshot().version,version);
});
test('duplicate open shares loading while overlapping save commands reject',async()=>{
 const f=fixture({mode:'edit',offerId:id}),gate=deferred();f.options.loadOffer=async()=>{await gate.promise;return source;};const session=f.session(),a=session.open(),b=session.open();assert.equal(a,b);await assert.rejects(session.save({data}),{code:'draft_request_pending'});gate.resolve();await a;
 const write=deferred();const g=fixture({mode:'edit',offerId:id,saveOffer:async()=>{await write.promise;return {id,last_updated:version};}}),other=g.session();await other.open();const first=other.save({data});await assert.rejects(other.save({data}),{code:'draft_request_pending'});write.resolve();await first;
});
test('account epochs and disposal discard late source and receipt results',async()=>{
 for(const dispose of [false,true]){const gate=deferred();let current=true;const f=fixture({mode:'edit',offerId:id,isCurrent:()=>current,loadOffer:async()=>{await gate.promise;return source;}}),session=f.session(),opening=session.open();if(dispose)session.dispose();else current=false;gate.resolve();await assert.rejects(opening,{code:'account_changed'});assert.throws(()=>session.getSnapshot(),{code:'account_changed'});}
 let current=true;const gate=deferred(),f=fixture({mode:'edit',offerId:id,isCurrent:()=>current,saveOffer:async()=>{await gate.promise;return {id,last_updated:'new'};}}),session=f.session();await session.open();const pending=session.save({data});await Promise.resolve();current=false;gate.resolve();await assert.rejects(pending,{code:'account_changed'});
});
test('snapshots and save inputs cannot mutate the session through shared references',async()=>{
 const f=fixture({mode:'edit',offerId:id}),session=f.session();const opened=await session.open();opened.data.buyer1='Other';assert.equal(session.getSnapshot().data.buyer1,'QA Buyer');const next={...data},saved=session.save({data:next});next.buyer1='Other';await saved;assert.equal(session.getSnapshot().data.buyer1,'QA Buyer');
});
test('mismatched source or inaccessible recovery fails closed without writes or silent empty interview',async()=>{
 for(const value of [null,{...source,id:newId},{...source,sourceId:newId},{...source,version:undefined}]){const f=fixture({mode:'edit',offerId:id,loadOffer:async()=>value}),session=f.session();await assert.rejects(session.open(),{code:'invalid_offer_source'});assert.equal(session.getSnapshot(),null);assert.equal(f.saves.length,0);}
 const f=fixture({loadOffer:async()=>{throw Error('offline');}});f.values.set(key,newId);await assert.rejects(f.session().open(),/offline/);assert.equal(f.values.get(key),newId);
});
test('a timed-out source lookup cannot populate a session when its result arrives late',async()=>{
 const gate=deferred(),f=fixture({mode:'edit',offerId:id,timeoutMs:5,loadOffer:async()=>{await gate.promise;return source;}}),session=f.session();await assert.rejects(session.open(),{code:'draft_save_unconfirmed'});gate.resolve();await new Promise(resolve=>setTimeout(resolve,1));assert.equal(session.getSnapshot(),null);
});
test('acknowledgement failure keeps the recovery edit lock and fixed context validation rejects bad inputs',async()=>{
 const f=fixture();f.values.set(key,newId);const session=f.session();await session.open();f.options.storage.removeItem=async()=>{throw Error('locked');};await assert.rejects(session.acknowledgeRecovery());await assert.rejects(session.save({data}),{code:'draft_recovery_pending'});assert.equal(session.getSnapshot().recovered,true);
 for(const overrides of [{userId:'bad'},{mode:'bad'},{mode:'edit'},{role:'admin'},{timeoutMs:0}])assert.throws(()=>createOfferInterviewSession({...f.options,...overrides}),TypeError);
});

test('remounts share pending noncancellable storage work and cannot race a replacement UUID',async()=>{
 const gate=deferred(),f=fixture();f.options.storage.setItem=async(key,value)=>{await gate.promise;f.values.set(key,value);};const first=f.session();await first.open();const save=first.save({data});await new Promise(resolve=>setTimeout(resolve,1));first.dispose();const second=f.session();await assert.rejects(second.open(),{code:'draft_request_pending'});gate.resolve();await assert.rejects(save,{code:'account_changed'});await second.open();assert.equal(second.getSnapshot().id,newId);assert.equal(second.getSnapshot().recovered,true);assert.equal(f.saves.length,0);
});

test('prepared owned source opens read-only and cannot be saved as a draft',async()=>{const f=fixture({mode:'edit',offerId:id,loadOffer:async(_user,_id,options)=>{assert.equal(options.mode,'inspect');return {...source,prepared:true,signatureRequestExists:true};}}),session=f.session();assert.equal((await session.open()).prepared,true);await assert.rejects(session.save({data}),{code:'offer_prepared'});assert.equal(f.saves.length,0);});
test('pending create which became prepared can be acknowledged without abandoning its existing packet',async()=>{const f=fixture({loadOffer:async(_user,identity,options)=>{assert.equal(options.mode,'inspect');return {...source,id:identity,sourceId:identity,prepared:true};}});f.values.set(key,newId);const session=f.session();assert.equal((await session.open()).recovered,true);assert.equal(session.getSnapshot().prepared,true);await session.acknowledgeRecovery();assert.equal(f.values.size,0);assert.equal(session.getSnapshot().prepared,true);await assert.rejects(session.save({data}),{code:'offer_prepared'});assert.equal(f.saves.length,0);});

test('profile snapshot is offered only to new/terms interviews, never saved edit or recovered offers',async()=>{const defaults={role:'agent',accountProfile:{agent_name:'New Profile'},session:{user:{email:'qa@example.com'}}};for(const mode of ['new','edit','terms']){const f=fixture({mode,offerId:mode==='new'?null:id,profileDefaults:defaults});if(mode==='terms')f.options.loadOffer=async()=>({...source,id:null,version:null});const session=f.session();defaults.accountProfile.agent_name='Captured';const opened=await session.open();assert.equal(!!opened.profileDefaults,mode!=='edit');if(mode!=='edit'){opened.profileDefaults.accountProfile.agent_name='Mutated';assert.notEqual(session.getSnapshot().profileDefaults.accountProfile.agent_name,'Mutated');}}
 const f=fixture({profileDefaults:defaults});f.values.set(key,newId);const session=f.session();assert.equal((await session.open()).profileDefaults,undefined);
});
