import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {getAddressLookupAvailability,loadAddressSuggestions,loadAddressDetails} from '../src/api/address-lookup.mjs';
const require=createRequire(import.meta.url),{createHandler}=require('../../lib/address-lookup-handler.js');
const user='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222',json=value=>new Response(JSON.stringify(value),{status:200});
function setup(enabled){
 let providerCalls=0;const handler=createHandler({enabled,googleKey:'fictional-provider-key',supabaseUrl:'https://fictional-project.invalid',supabaseKey:'fictional-public-key',fetchImpl:async(url)=>{
  if(url.includes('/auth/v1/user'))return json({id:user});providerCalls++;
  return json(url.includes(':autocomplete')?{suggestions:[{placePrediction:{placeId:'QA',text:{text:'100 QA Way, Sherman, TX'}}}]}:{id:'QA',formattedAddress:'100 QA Way, Sherman, TX',addressComponents:[{longText:'QA Way',shortText:'QA Way',types:['route']}]});
 }});
 const client={auth:{getSession:async()=>({data:{session:{user:{id:user},access_token:'fictional-session'}}})}};
 const options={fetchImpl:async(_url,init)=>{let status,payload;await handler({method:init.method,headers:Object.fromEntries(Object.entries(init.headers).map(([key,value])=>[key.toLowerCase(),value])),body:JSON.parse(init.body)},{setHeader(){},status(value){status=value;return this;},json(value){payload=value;}});return new Response(JSON.stringify(payload),{status});}};
 return {client,options,providerCalls:()=>providerCalls};
}
test('native capability probe and disabled gateway make zero Google calls through the actual handler',async()=>{
 const f=setup(false);assert.equal(await getAddressLookupAvailability(f.client,user,f.options),false);await assert.rejects(loadAddressSuggestions(f.client,user,'100 QA',session,f.options),{code:'address_lookup_unavailable'});assert.equal(f.providerCalls(),0);
});
test('native suggestion/detail round trip interoperates with the authenticated handler and legacy address components',async()=>{
 const f=setup(true);assert.equal(await getAddressLookupAvailability(f.client,user,f.options),true);assert.equal(f.providerCalls(),0);const predictions=await loadAddressSuggestions(f.client,user,'100 QA',session,f.options);assert.deepEqual(predictions,[{placeId:'QA',label:'100 QA Way, Sherman, TX'}]);const selected=await loadAddressDetails(f.client,user,predictions[0].placeId,session,f.options);assert.deepEqual(selected.components,[{long_name:'QA Way',short_name:'QA Way',types:['route']}]);assert.equal(f.providerCalls(),2);
});
