import test from 'node:test';
import assert from 'node:assert/strict';
import {createAddressPicker} from '../src/interview/address-picker.mjs';
const token='11111111-1111-4111-8111-111111111111',next='22222222-2222-4222-8222-222222222222';
const wait=()=>new Promise(resolve=>setTimeout(resolve,5)),deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture(overrides={}){const states=[],selected=[],requests=[];let tokens=0;const options={available:async()=>true,suggest:async(query,token,guards)=>{requests.push({query,token,guards});return [{placeId:query,label:query}];},details:async placeId=>({placeId,formattedAddress:'QA Selected',components:[]}),createSessionToken:()=>tokens++?next:token,onChange:state=>states.push(state),onSelect:value=>selected.push(value),debounceMs:0,...overrides};return {states,selected,requests,options,picker:createAddressPicker(options)};}
test('typing debounces to the latest query and suggestions share one session until selection',async()=>{
 const f=fixture();f.picker.update('100');f.picker.update('100 Q');f.picker.update('100 QA');await wait();assert.deepEqual(f.requests.map(x=>x.query),['100 QA']);f.picker.update('100 QA W');await wait();assert.equal(f.requests[0].token,f.requests[1].token);assert.equal(f.picker.getState().status,'ready');
});
test('disabled capability never sends a provider query and manual entry remains available',async()=>{
 const f=fixture({available:async()=>false});f.picker.update('100 QA');await wait();assert.equal(f.requests.length,0);assert.equal(f.picker.getState().status,'unavailable');assert.match(f.picker.getState().message,/enter the complete address/);
});
test('out-of-order prediction responses cannot replace newer suggestions',async()=>{
 const first=deferred(),second=deferred(),f=fixture({suggest:query=>query==='100 Old'?first.promise:second.promise});f.picker.update('100 Old');await wait();f.picker.update('100 New');await wait();second.resolve([{placeId:'new',label:'100 New'}]);await wait();first.resolve([{placeId:'old',label:'100 Old'}]);await wait();assert.deepEqual(f.picker.getState().suggestions,[{placeId:'new',label:'100 New'}]);
});
test('typing after a selection request aborts it and stale details cannot fill the form',async()=>{
 const gate=deferred(),f=fixture({details:()=>gate.promise});f.picker.update('100 QA');await wait();const selection=f.picker.select('100 QA');f.picker.update('200 New');gate.resolve({placeId:'100 QA',formattedAddress:'Old',components:[]});assert.equal(await selection,false);await wait();assert.equal(f.selected.length,0);assert.equal(f.picker.getState().query,'200 New');
});
test('one detail request consumes the search session and duplicate taps cannot select twice',async()=>{
 const gate=deferred(),tokens=[];const f=fixture({details:async(id,sessionToken)=>{tokens.push(sessionToken);await gate.promise;return {placeId:id,formattedAddress:'QA Selected',components:[]};}});f.picker.update('100 QA');await wait();const first=f.picker.select('100 QA');assert.equal(await f.picker.select('100 QA'),false);gate.resolve();assert.equal(await first,true);assert.equal(f.selected.length,1);assert.deepEqual(tokens,[token]);f.picker.update('200 QA');await wait();assert.equal(f.requests.at(-1).token,next);
});
test('failed or mismatched details never mutate the form and retry starts a fresh provider session',async()=>{
 const f=fixture({details:async()=>({placeId:'other',formattedAddress:'Other',components:[]})});f.picker.update('100 QA');await wait();assert.equal(await f.picker.select('100 QA'),false);assert.equal(f.selected.length,0);assert.equal(f.picker.getState().status,'error');f.picker.retry();await wait();assert.equal(f.requests.at(-1).token,next);
});
test('cancel and dispose clear suggestions and suppress all late state and selection effects',async()=>{
 const gate=deferred(),f=fixture({suggest:()=>gate.promise});f.picker.update('100 QA');await wait();f.picker.cancel();assert.equal(f.picker.getState().suggestions.length,0);gate.resolve([{placeId:'old',label:'Old'}]);await wait();assert.equal(f.picker.getState().status,'idle');const count=f.states.length;f.picker.dispose();f.picker.update('200 QA');await wait();assert.equal(f.states.length,count);assert.equal(f.picker.getState().query,'');
});
test('capability is shared while typing; only the latest eligible query dispatches after it resolves',async()=>{
 const gate=deferred();let probes=0;const f=fixture({available:async()=>{probes++;return gate.promise;}});f.picker.update('100 First');await wait();f.picker.update('200 Last');await wait();gate.resolve(true);await wait();assert.equal(probes,1);assert.deepEqual(f.requests.map(x=>x.query),['200 Last']);
});
test('availability errors can retry without an automatic request loop or leaked diagnostics',async()=>{
 let probes=0;const f=fixture({available:async()=>{if(!probes++)throw Error('private details');return true;}});f.picker.update('100 QA');await wait();assert.equal(f.picker.getState().status,'error');assert.doesNotMatch(f.picker.getState().message,/private/);assert.equal(f.requests.length,0);f.picker.retry();await wait();assert.equal(f.requests.length,1);
});
test('short/invalid queries never dispatch and results are bounded, deduplicated and copied',async()=>{
 const f=fixture({suggest:async()=>Array(8).fill({placeId:'same',label:'QA'})});for(const value of ['','a','ab','x'.repeat(251),'100\nQA'])f.picker.update(value);await wait();assert.equal(f.requests.length,0);f.picker.update('100 QA');await wait();const state=f.picker.getState();assert.equal(state.suggestions.length,1);state.suggestions[0].label='Changed';assert.equal(f.picker.getState().suggestions[0].label,'QA');assert.equal(await f.picker.select('not-displayed'),false);
});
test('an invalidated account or rejected model selection cannot publish a success',async()=>{
 let current=true;const gate=deferred(),f=fixture({isCurrent:()=>current,suggest:()=>gate.promise});f.picker.update('100 QA');await wait();current=false;gate.resolve([{placeId:'qa',label:'QA'}]);await wait();assert.equal(f.picker.getState().suggestions.length,0);assert.equal(await f.picker.select('qa'),false);
 const other=fixture({onSelect:()=>{throw Error('invalid location');}});other.picker.update('100 QA');await wait();assert.equal(await other.picker.select('100 QA'),false);assert.equal(other.picker.getState().status,'error');
});
