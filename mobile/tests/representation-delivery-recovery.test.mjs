import test from 'node:test';
import assert from 'node:assert/strict';
import {createRepresentationDeliveryRecovery} from '../src/data/representation-delivery-recovery.mjs';
import {owner} from './helpers/representation-fixtures.mjs';
const id='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const context=()=>({userId:owner,formCode:'TXR-1507',agreementId:id,isCurrent:()=>true});
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
function fixture(){const values=new Map(),events=[],storage={getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{events.push(['set',key,value]);values.set(key,value);},removeItem:async key=>{events.push(['remove',key]);values.delete(key);}};return{values,events,storage,recovery:createRepresentationDeliveryRecovery({storage})};}
test('only the agreement UUID is durably read back before one Send; success does not prematurely clear recovery',async()=>{
 const f=fixture();assert.equal(await f.recovery.read(context()),null);let sends=0;const result=await f.recovery.submit(context(),async()=>{sends++;assert.equal([...f.values.values()][0],id);return {confirmed:true};});assert.deepEqual(result,{confirmed:true});assert.equal(sends,1);assert.equal([...f.values.values()][0],id);assert.equal(f.events[0][2],id);assert.doesNotMatch(JSON.stringify(f.events),/name|email|PDF|token/);await f.recovery.release(context());assert.equal(f.values.size,0);
});
test('a lost response survives a new recovery instance and cannot be replaced by another agreement',async()=>{
 const f=fixture();await assert.rejects(f.recovery.submit(context(),async()=>{throw Error('lost response');}));const next=createRepresentationDeliveryRecovery({storage:f.storage});assert.equal(await next.read(context()),id);let sent=false;await assert.rejects(next.submit({...context(),agreementId:other},async()=>sent=true));assert.equal(sent,false);assert.equal([...f.values.values()][0],id);
});
test('two controllers share a single in-flight lane and never submit concurrent Sends',async()=>{
 const f=fixture(),wait=gate(),next=createRepresentationDeliveryRecovery({storage:f.storage});let sends=0;const one=f.recovery.submit(context(),async()=>{sends++;await wait.promise;return true;});await new Promise(r=>setImmediate(r));await assert.rejects(next.submit(context(),async()=>sends++),{code:'representation_delivery_pending'});wait.resolve();assert.equal(await one,true);assert.equal(sends,1);
});
test('storage failures, failed readback and malformed values never fall back to unsecured or untracked sending',async()=>{
 for(const defect of ['write','readback','corrupt']){const f=fixture();if(defect==='write')f.storage.setItem=async()=>{throw Error('PRIVATE');};if(defect==='readback')f.storage.setItem=async()=>{};if(defect==='corrupt')f.values.set(`hof.representation-delivery.${owner}.TXR-1507`,'PRIVATE bad value');let sends=0;await assert.rejects(f.recovery.submit(context(),async()=>sends++),e=>e.code==='representation_delivery_storage'&&!/PRIVATE/.test(e.message));assert.equal(sends,0);}
});
test('timeout retains the lane until noncancellable storage finishes and never sends late',async()=>{
 const f=fixture(),wait=gate();f.storage.setItem=async(key,value)=>{await wait.promise;f.values.set(key,value);};const recovery=createRepresentationDeliveryRecovery({storage:f.storage,timeoutMs:5});let sends=0;await assert.rejects(recovery.submit(context(),async()=>sends++));await assert.rejects(recovery.submit(context(),async()=>sends++),{code:'representation_delivery_pending'});wait.resolve();await new Promise(r=>setImmediate(r));assert.equal(sends,0);assert.equal(await recovery.read(context()),id);
});
test('account changes during reservation prevent the network action; release cannot erase a different agreement',async()=>{
 const f=fixture();let current=true,sends=0;f.storage.setItem=async(key,value)=>{f.values.set(key,value);current=false;};await assert.rejects(f.recovery.submit({...context(),isCurrent:()=>current},async()=>sends++),{code:'account_changed'});assert.equal(sends,0);assert.equal([...f.values.values()][0],id);await assert.rejects(f.recovery.release({...context(),agreementId:other}));assert.equal([...f.values.values()][0],id);
});
