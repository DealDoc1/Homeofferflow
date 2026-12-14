import assert from 'node:assert/strict';
import test from 'node:test';
import {createFullOfferCreateRecovery} from '../src/data/full-offer-create-recovery.mjs';
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const data={buyer1:'Fictional buyer',price:100000,hoa:'no'},receipt={id,last_updated:'2026-12-08T12:00:00Z'},source={id,sourceId:id,data};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture(overrides={}){
 const values=new Map(),calls=[];
 const adapters={storage:{getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{values.set(key,value);},removeItem:async key=>{values.delete(key);}},createRequestId:()=>id,saveOffer:async(...args)=>{calls.push(args);return receipt;},loadOffer:async()=>source,...overrides};
 return {values,calls,adapters,make:()=>createFullOfferCreateRecovery(adapters),key:`hof.offer-create.${user}`};
}
test('create persists and reads back a UUID before dispatch, then clears only confirmed receipt',async()=>{
 const f=fixture();f.adapters.saveOffer=async(uid,body,options)=>{assert.equal(f.values.get(f.key),id);assert.equal(uid,user);assert.deepEqual(body,{data,clientRequestId:id});assert.equal(options.isCurrent(),true);return receipt;};
 assert.deepEqual(await f.make().save({userId:user,data}),{...receipt,cleanupPending:false});assert.equal(f.values.size,0);
});
test('uncertain saves keep the request across new coordinator instances and retry the same UUID',async()=>{
 const f=fixture();let attempt=0;f.adapters.saveOffer=async(_user,body)=>{f.calls.push(body);if(!attempt++)throw new Error('network');return receipt;};
 await assert.rejects(f.make().save({userId:user,data}),/network/);assert.equal(f.values.get(f.key),id);
 assert.deepEqual(await f.make().recover({userId:user}),{kind:'saved_offer',requestId:id,offer:source});
 await f.make().save({userId:user,data});assert.deepEqual(f.calls.map(x=>x.clientRequestId),[id,id]);
});
test('recovery does not clear absent or uncertain records and never creates an offer',async()=>{
 const f=fixture();assert.deepEqual(await f.make().recover({userId:user}),{kind:'none'});f.values.set(f.key,id);
 f.adapters.loadOffer=async()=>{throw Object.assign(new Error(),{code:'offer_unavailable'});};
 assert.deepEqual(await f.make().recover({userId:user}),{kind:'not_found',requestId:id});assert.equal(f.values.get(f.key),id);assert.equal(f.calls.length,0);
 f.adapters.loadOffer=async()=>{throw new Error('offline');};await assert.rejects(f.make().recover({userId:user}),/offline/);assert.equal(f.values.get(f.key),id);
});
test('broken storage and corrupt keys fail closed before writes without replacing recovery identity',async()=>{
 for(const value of ['', '{}', 'invalid',42]){const f=fixture();f.values.set(f.key,value);await assert.rejects(f.make().save({userId:user,data}),{code:'draft_recovery_storage'});assert.equal(f.calls.length,0);assert.equal(f.values.get(f.key),value);}
 for(const method of ['getItem','setItem']){const f=fixture();f.adapters.storage[method]=async()=>{throw new Error('private storage details');};await assert.rejects(f.make().save({userId:user,data}),{code:'draft_recovery_storage'});assert.equal(f.calls.length,0);}
 const f=fixture();f.adapters.storage.setItem=async()=>{};await assert.rejects(f.make().save({userId:user,data}),{code:'draft_recovery_storage'});assert.equal(f.calls.length,0);
});
test('answers are captured before async work, while storage contains only a namespaced UUID',async()=>{
 const f=fixture(),gate=deferred();f.adapters.storage.getItem=async key=>{await gate.promise;return f.values.get(key)??null;};const edited={...data},operation=f.make().save({userId:user,data:edited});edited.price=200000;gate.resolve();await operation;assert.equal(f.calls[0][1].data.price,100000);assert.equal(f.key.includes('buyer'),false);
});
test('duplicate commands reject while the same account is busy, different accounts remain isolated',async()=>{
 const f=fixture(),gate=deferred();f.adapters.saveOffer=async()=>{await gate.promise;return receipt;};const coordinator=f.make(),first=coordinator.save({userId:user,data});await assert.rejects(coordinator.save({userId:user,data:{...data,price:2}}),{code:'draft_request_pending'});await assert.rejects(coordinator.recover({userId:user}),{code:'draft_request_pending'});assert.deepEqual(await coordinator.recover({userId:other}),{kind:'none'});gate.resolve();await first;
});
test('account epoch changes during storage prevent server writes and retain the UUID',async()=>{
 const f=fixture();let current=true;const set=f.adapters.storage.setItem;f.adapters.storage.setItem=async(...args)=>{await set(...args);current=false;};await assert.rejects(f.make().save({userId:user,data,isCurrent:()=>current}),{code:'account_changed'});assert.equal(f.calls.length,0);assert.equal(f.values.get(f.key),id);
});
test('late and mismatched server receipts cannot clear recovery metadata',async()=>{
 for(const saved of [{...receipt,id:other},{id},null]){const f=fixture({saveOffer:async()=>saved});await assert.rejects(f.make().save({userId:user,data}),{code:'draft_save_unconfirmed'});assert.equal(f.values.get(f.key),id);}
 const f=fixture();let current=true;f.adapters.saveOffer=async()=>{current=false;return receipt;};await assert.rejects(f.make().save({userId:user,data,isCurrent:()=>current}),{code:'account_changed'});assert.equal(f.values.get(f.key),id);
});
test('cleanup failure reports confirmed save and keeps a recoverable reference',async()=>{
 const f=fixture();f.adapters.storage.removeItem=async()=>{throw new Error('storage');};assert.deepEqual(await f.make().save({userId:user,data}),{...receipt,cleanupPending:true});assert.equal(f.values.get(f.key),id);assert.equal((await f.make().recover({userId:user})).kind,'saved_offer');
});
test('acknowledgment verifies owned source before deleting the exact recovery identity',async()=>{
 const f=fixture();f.values.set(f.key,id);await assert.rejects(f.make().acknowledge({userId:user,requestId:other}),{code:'draft_save_unconfirmed'});assert.equal(f.values.get(f.key),id);
 f.adapters.loadOffer=async()=>({...source,id:other});await assert.rejects(f.make().acknowledge({userId:user,requestId:id}),{code:'draft_save_unconfirmed'});assert.equal(f.values.get(f.key),id);
 f.adapters.loadOffer=async()=>source;assert.deepEqual(await f.make().acknowledge({userId:user,requestId:id}),{id});assert.equal(f.values.size,0);
});
test('deadline blocks late dispatch and keeps a storage lane locked until its write settles',async()=>{
 const f=fixture({timeoutMs:10}),gate=deferred();f.adapters.storage.setItem=async(key,value)=>{await gate.promise;f.values.set(key,value);};const coordinator=f.make();await assert.rejects(coordinator.save({userId:user,data}),{code:'draft_save_unconfirmed'});await assert.rejects(coordinator.save({userId:user,data}),{code:'draft_request_pending'});gate.resolve();await new Promise(resolve=>setTimeout(resolve,1));assert.equal(f.calls.length,0);assert.equal(f.values.get(f.key),id);assert.equal((await coordinator.recover({userId:user})).kind,'saved_offer');
});
test('malformed account, generated IDs, missing adapters and invalid timeout cause no server writes',async()=>{
 const f=fixture();await assert.rejects(f.make().save({userId:'bad',data}),{code:'session_expired'});f.adapters.createRequestId=()=>null;await assert.rejects(f.make().save({userId:user,data}),{code:'draft_recovery_storage'});assert.equal(f.calls.length,0);assert.throws(()=>createFullOfferCreateRecovery({}),TypeError);assert.throws(()=>createFullOfferCreateRecovery({...f.adapters,timeoutMs:0}),TypeError);
});

test('confirmed logical create contexts cannot make a second draft when later edits arrive',async()=>{
 const f=fixture(),coordinator=f.make();await coordinator.save({userId:user,data});await assert.rejects(coordinator.save({userId:user,data:{...data,price:200000}}),{code:'draft_already_saved'});assert.equal(f.calls.length,1);assert.equal(f.values.size,0);
});
