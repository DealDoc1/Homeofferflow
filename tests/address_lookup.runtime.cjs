const test=require('node:test'),assert=require('node:assert/strict');
const {createHandler}=require('../lib/address-lookup-handler');
const user='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222';
const json=(body,status=200)=>new Response(JSON.stringify(body),{status});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(overrides={}){
 const calls=[];const options={enabled:true,googleKey:'fictional-google-secret',supabaseUrl:'https://fictional-project.invalid',supabaseKey:'fictional-public-key',fetchImpl:async(url,init)=>{calls.push({url,init});if(url.includes('/auth/v1/user'))return json({id:user});if(url.includes(':autocomplete'))return json({suggestions:[{placePrediction:{placeId:'QA_place',text:{text:'100 QA Way, Sherman, TX, USA'}}}]});return json({id:'QA_place',formattedAddress:'100 QA Way, Sherman, TX, USA',addressComponents:[{longText:'100',shortText:'100',types:['street_number']},{longText:'QA Way',shortText:'QA Way',types:['route']} ]});},...overrides};
 const handle=createHandler(options);
 async function request(body={operation:'capabilities'},extra={}){let status,payload,writes=0,headers={};const req={method:'POST',headers:{authorization:'Bearer fictional-session'},body,...extra};const res={setHeader:(key,value)=>{headers[key]=value;},status(value){status=value;return this;},json(value){writes++;payload=value;return value;}};await handle(req,res);return {get status(){return status;},get payload(){return payload;},get writes(){return writes;},headers};}
 return {calls,options,request};
}
test('authenticated capability is free and default disabled configuration never contacts Google',async()=>{
 for(const overrides of [{enabled:false},{googleKey:''}]){const f=fixture(overrides),result=await f.request();assert.equal(result.status,200);assert.deepEqual(result.payload,{ok:true,enabled:false});assert.equal(f.calls.length,1);const lookup=await f.request({operation:'suggest',input:'100 QA',sessionToken:session});assert.equal(lookup.status,503);assert.equal(f.calls.filter(x=>x.url.includes('googleapis')).length,0);}
});
test('autocomplete limits fields/country, binds session to owner and never returns credentials or provider diagnostics',async()=>{
 const f=fixture(),result=await f.request({operation:'suggest',input:' 100 QA ',sessionToken:session});assert.equal(result.status,200);assert.deepEqual(result.payload,{ok:true,suggestions:[{placeId:'QA_place',label:'100 QA Way, Sherman, TX, USA'}]});const request=f.calls[1],body=JSON.parse(request.init.body);assert.equal(request.url,'https://places.googleapis.com/v1/places:autocomplete');assert.equal(body.input,'100 QA');assert.deepEqual(body.includedRegionCodes,['us']);assert.equal(body.includeQueryPredictions,false);assert.equal(body.sessionToken.length,36);assert.notEqual(body.sessionToken,session);assert.equal(request.init.headers['X-Goog-FieldMask'],'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text');assert.equal(request.init.redirect,'error');assert.doesNotMatch(JSON.stringify(result.payload),/fictional-google|fictional-session/);assert.equal(result.headers['Cache-Control'],'private, no-store');
 await f.request({operation:'details',placeId:'QA_place',sessionToken:session});const details=f.calls[3],url=new URL(details.url);assert.equal(url.searchParams.get('sessionToken'),body.sessionToken);assert.equal(url.origin,'https://places.googleapis.com');assert.equal(details.init.headers['X-Goog-FieldMask'],'id,formattedAddress,addressComponents');
});
test('details normalize address components without returning unrelated Google content',async()=>{
 const f=fixture(),result=await f.request({operation:'details',placeId:'QA_place',sessionToken:session});assert.equal(result.status,200);assert.equal(result.payload.placeId,'QA_place');assert.deepEqual(result.payload.components[0],{long_name:'100',short_name:'100',types:['street_number']});assert.deepEqual(Object.keys(result.payload).sort(),['ok','placeId','formattedAddress','components'].sort());
});
test('invalid bodies, oversized strings, missing sessions and arbitrary provider URLs cannot dispatch requests',async()=>{
 const f=fixture();for(const body of [null,[],{},'bad-json',{operation:'details',placeId:'https://evil.invalid',sessionToken:session},{operation:'suggest',input:'ab',sessionToken:session},{operation:'suggest',input:'a'.repeat(251),sessionToken:session},{operation:'suggest',input:'abc\nsecret',sessionToken:session},{operation:'suggest',input:'100 QA',sessionToken:'bad'},{operation:'suggest',input:'100 QA',sessionToken:session,url:'https://evil.invalid'},{operation:'capabilities',input:'x'.repeat(5000)}])assert.equal((await f.request(body)).status,400);assert.equal(f.calls.length,0);
 assert.equal((await f.request({operation:'capabilities'},{method:'GET'})).status,405);assert.equal((await f.request({operation:'capabilities'},{headers:{}})).status,401);assert.equal(f.calls.length,0);
});
test('only a verified auth response permits a provider call; auth outages are not treated as signed in',async()=>{
 for(const response of [json({},401),json({},403),json({},500),json({id:'bad'})]){const f=fixture({fetchImpl:async()=>response}),result=await f.request({operation:'suggest',input:'100 QA',sessionToken:session});assert.ok([401,503].includes(result.status));}
 for(const overrides of [{supabaseUrl:'http://unsafe.invalid'},{supabaseUrl:'https://unsafe.invalid/path'},{supabaseKey:''}]){const f=fixture(overrides);assert.equal((await f.request()).status,503);assert.equal(f.calls.length,0);}
});
test('provider errors and malformed bodies stay static and never leak key/query/error text',async()=>{
 for(const provider of [json({error:'fictional-google-secret private address'},403),json({error:'private'},429),new Response('not-json'),json({suggestions:{}}),new Response('a'.repeat(256*1024+1))]){let count=0;const f=fixture({fetchImpl:async()=>++count===1?json({id:user}):provider}),result=await f.request({operation:'suggest',input:'100 QA',sessionToken:session});assert.ok([429,502].includes(result.status));assert.doesNotMatch(JSON.stringify(result.payload),/fictional|private|100 QA/);}
});
test('details reject mismatched identity and malformed component arrays',async()=>{
 for(const value of [{id:'Other',formattedAddress:'QA',addressComponents:[]},{id:'QA_place',formattedAddress:'QA',addressComponents:[{longText:'QA',types:'route'}]},{id:'QA_place',formattedAddress:'QA',addressComponents:Array(51).fill({})}]){let count=0;const f=fixture({fetchImpl:async()=>++count===1?json({id:user}):json(value)});assert.equal((await f.request({operation:'details',placeId:'QA_place',sessionToken:session})).status,502);}
});
test('per-instance owner quota bounds provider calls and expires without being represented as a global cap',async()=>{
 let now=0;const f=fixture({now:()=>now});for(let i=0;i<30;i++)assert.equal((await f.request({operation:'suggest',input:'100 QA',sessionToken:session})).status,200);assert.equal((await f.request({operation:'suggest',input:'100 QA',sessionToken:session})).status,429);assert.equal(f.calls.filter(x=>x.url.includes('googleapis')).length,30);now=60_000;assert.equal((await f.request({operation:'suggest',input:'100 QA',sessionToken:session})).status,200);
});
test('whole-operation timeout suppresses late auth dispatch and late response emission',async()=>{
 const gate=deferred();let calls=0;const f=fixture({timeoutMs:5,fetchImpl:async()=>{calls++;await gate.promise;return json({id:user});}}),result=await f.request({operation:'suggest',input:'100 QA',sessionToken:session});assert.equal(result.status,504);gate.resolve();await new Promise(r=>setTimeout(r,1));assert.equal(calls,1);assert.equal(result.writes,1);
 const provider=deferred();let count=0;const other=fixture({timeoutMs:5,fetchImpl:async()=>++count===1?json({id:user}):provider.promise}),second=await other.request({operation:'suggest',input:'100 QA',sessionToken:session});provider.resolve(json({suggestions:[]}));await new Promise(r=>setTimeout(r,1));assert.equal(second.status,504);assert.equal(second.writes,1);
});

test('existing checkout function dispatches address lookup separately from Stripe and keeps draft routing intact',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');let addresses=0,drafts=0,stripe=0;
 const sandbox={module:{exports:{}},require(name){if(name==='stripe')return function(){stripe++;throw Error('unexpected billing');};if(name==='../lib/checkout_payload')return {};if(name==='../lib/address-lookup-handler')return async()=>{addresses++;return 'address';};if(name==='../lib/offer-draft-handler')return async()=>{drafts++;return 'draft';};throw Error('Unexpected module');}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../api/create-checkout.js'),'utf8'),sandbox);
 assert.equal(await sandbox.module.exports({query:{__hof_route:'address-lookup'}},{}),'address');assert.equal(await sandbox.module.exports({query:{__hof_route:'offer-draft'}},{}),'draft');assert.equal(addresses,1);assert.equal(drafts,1);assert.equal(stripe,0);
 const config=JSON.parse(fs.readFileSync(require.resolve('../vercel.json'),'utf8'));assert.equal(config.git.deploymentEnabled,false);assert.deepEqual(config.rewrites.find(x=>x.source==='/api/address-lookup'),{source:'/api/address-lookup',destination:'/api/create-checkout?__hof_route=address-lookup'});
});

test('provider sessions are isolated between verified users and never carry their bearer credentials',async()=>{
 const tokens=[];let second=false;
 const f=fixture({fetchImpl:async(url,init)=>{
  if(url.includes('/auth/v1/user')){assert.equal(init.headers.apikey,'fictional-public-key');return json({id:second?'33333333-3333-4333-8333-333333333333':user,user_metadata:{role:'admin'}});}
  assert.equal(init.headers.Authorization,undefined);assert.equal(init.headers.apikey,undefined);assert.equal(url.includes('fictional-google-secret'),false);const body=JSON.parse(init.body);tokens.push(body.sessionToken);assert.equal(JSON.stringify(body).includes('fictional-session'),false);return json({suggestions:[]});
 }});
 await f.request({operation:'suggest',input:'100 QA',sessionToken:session});second=true;await f.request({operation:'suggest',input:'100 QA',sessionToken:session});assert.notEqual(tokens[0],tokens[1]);
});
