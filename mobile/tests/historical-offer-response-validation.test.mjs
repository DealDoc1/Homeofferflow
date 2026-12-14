import assert from 'node:assert/strict';
import test from 'node:test';
import {createClient} from '@supabase/supabase-js';
import {searchAgentOffers,OFFER_HISTORY_SEARCH_LIMIT} from '../src/data/agent-workspace.mjs';

async function search(data,{offset=0}={}) {
  const calls=[];
  const client=createClient('https://fixture.supabase.co','fictional-anon',{
    auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async url=>{
      calls.push(new URL(url));
      return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
    }}
  });
  try {return {result:await searchAgentOffers(client,'owner-a','Jordan',{offset}),calls};}
  finally {
    assert.equal(calls.length,1,'Read failure never repeats the request');
    assert.equal(calls[0].searchParams.get('user_id'),'eq.owner-a');
    assert.equal(calls[0].searchParams.get('deleted_at'),'is.null');
  }
}
const failed=async data=>assert.rejects(search(data),error=>{
  assert.equal(error.message,'We couldn’t search older offers. Try again.');
  assert.doesNotMatch(error.message,/PRIVATE|fixture\.supabase|undefined|TypeError/);
  return true;
});

test('successful HTTP with an invalid collection is a failed search, never an empty result',async()=>{
  for(const body of [null,{},false,0,'PRIVATE_DIAGNOSTIC',{error:'PRIVATE_PROVIDER_RESPONSE'}])await failed(body);
});
test('invalid rows cannot become offer cards or misleading partial results',async()=>{
  for(const row of [null,[],true,'PRIVATE_ROW',{}, {id:null},{id:42},{id:''},{id:'unsafe id'},
    {id:'a'.repeat(129)},{id:'bad\nvalue'},{id:'valid',buyer_name:{}},{id:'valid',buyer2_name:['PRIVATE']},
    {id:'valid',property_address:{}},{id:'valid',status:[]},{id:'valid',created_at:123}]){
    await failed([{id:'ordinary',buyer_name:'Jordan'},row]);
  }
});
test('duplicate IDs and pages larger than the requested lookahead fail before pagination advances',async()=>{
  await failed([{id:'same'},{id:'same'}]);
  await failed(Array.from({length:OFFER_HISTORY_SEARCH_LIMIT+2},(_,i)=>({id:'offer-'+i})));
  const {result}=await search(Array.from({length:OFFER_HISTORY_SEARCH_LIMIT+1},(_,i)=>({id:'offer-'+i})),{offset:100});
  assert.equal(result.offers.length,100);assert.equal(result.hasMoreMatches,true);assert.equal(result.nextOffset,200);
});
test('confirmed empty search remains a valid empty result at the requested offset',async()=>{
  const {result}=await search([],{offset:100});
  assert.deepEqual(result,{offers:[],hasMoreMatches:false,nextOffset:100});
});
test('existing Unicode and legacy co-buyer/price normalization remains compatible',async()=>{
  const row={id:'valid',buyer_name:' José Núñez ',buyer2_name:null,buyer2_current_name:{unusable:true},
    buyer2_legacy_name:' Zoë 李 ',offer_price:null,legacy_offer_price:'$425,000.50',property_address:'18 Málaga Lane'};
  const original=structuredClone(row);
  const {result}=await search([row]);
  assert.equal(result.offers[0].buyer_name,'José Núñez');assert.equal(result.offers[0].buyer2_name,'Zoë 李');
  assert.equal(result.offers[0].offer_price,425000.5);assert.deepEqual(row,original);
  assert.equal(result.hasMoreMatches,false);assert.equal(result.nextOffset,1);
});
