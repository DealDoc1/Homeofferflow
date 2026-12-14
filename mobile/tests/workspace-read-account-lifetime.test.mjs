import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createAccountRequestGate} from '../src/data/account-request-gate.mjs';

const app=await readFile(new URL('../App.jsx',import.meta.url),'utf8');
function fixture(name,operation){
 const gate=createAccountRequestGate();gate.setUser('account-a');
 const prefix='const '+name+' = useCallback(';
 const start=app.indexOf(prefix),end=app.indexOf('}, [',start);
 assert.ok(start>=0 && end>start);
 const arrow=app.slice(start+prefix.length,end+1);
 const updates=[];let calls=0;
 const request=async(...args)=>{calls++;return operation(...args);};
 const callback=new Function('session','requestGateRef','supabase','searchAgentOffers',
  'refreshOfferSignatureStatus','loadOfferActivityPage','setWorkspace','return ('+arrow+');')(
  {user:{id:'account-a'},access_token:'fictional'}, {current:gate},{auth:{}},
  request,request,request,fn=>updates.push(fn));
 return {callback,gate,updates,calls:()=>calls};
}
const scenarios=[
 ['searchOlderOffers','qa query',{offers:[{id:'qa-offer'}]}],
 ['refreshSigningStatus',{id:'qa-offer'},{status:'Viewed',emailDeliveryBounced:false}],
 ['loadActivity',{id:'qa-offer'},{events:[{type:'viewed'}]}]
];
for(const [name,input,result] of scenarios){
 test(name+' rejects a response from before same-account sign-out/sign-in',async()=>{
  let finish;const pending=new Promise(resolve=>{finish=resolve;});
  const f=fixture(name,async()=>pending);
  const reading=f.callback(input);
  f.gate.setUser(null);f.gate.setUser('account-a');finish(result);
  await assert.rejects(reading,/account changed/);
  assert.equal(f.updates.length,0);
 });
 test(name+' remains usable across an ordinary same-account refresh',async()=>{
  let finish;const pending=new Promise(resolve=>{finish=resolve;});
  const f=fixture(name,async()=>pending);
  const reading=f.callback(input);
  f.gate.begin('account-a');f.gate.setUser('account-a');finish(result);
  assert.deepEqual(await reading,result);
  assert.equal(f.calls(),1);
 });
 test(name+' makes no request when the account already changed',async()=>{
  const f=fixture(name,async()=>result);f.gate.setUser('account-b');
  await assert.rejects(f.callback(input),/Sign in again/);
  assert.equal(f.calls(),0);
 });
}
test('a queued signing-status updater cannot overwrite the next account lifetime',async()=>{
 const f=fixture('refreshSigningStatus',async()=>({status:'Viewed'}));
 await f.callback({id:'qa-offer'});
 assert.equal(f.updates.length,1);
 f.gate.setUser('account-b');f.gate.setUser('account-a');
 const current={offers:[{id:'qa-offer',signwell_status:'Buyer Signatures Complete'}]};
 assert.equal(f.updates[0](current),current);
});

test('a current signing refresh still updates its offer and preserves bounce evidence',async()=>{
 const f=fixture('refreshSigningStatus',async()=>({status:'Viewed',emailDeliveryBounced:false}));
 await f.callback({id:'qa-offer'});
 const other={id:'other-offer',signwell_status:'Draft - not sent'};
 const current={account:{id:'account-a'},offers:[
  {id:'qa-offer',signwell_status:'Awaiting Buyer Signature',email_delivery_bounced:true},other]};
 const updated=f.updates[0](current);
 assert.equal(updated.offers[0].signwell_status,'Viewed');
 assert.equal(updated.offers[0].email_delivery_bounced,true);
 assert.equal(updated.offers[1],other);
 assert.equal(updated.account,current.account);
});
