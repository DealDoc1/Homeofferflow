import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {loadCompletionPartner,projectCompletionPartner,openCompletionPartnerContact,PARTNER_LABELS} from '../src/partners/completion-partner.mjs';
const id='22222222-2222-4222-8222-222222222222';
const row={id,partner_name:'QA Title',partner_type:'title',market_area:'North Texas',placement_tier:'exclusive_market',is_category_founder:true,public_contact_name:'QA Representative',public_contact_phone:'+12145550123',public_headshot_url:'https://example.test/person.png',logo_url:'https://example.test/logo.png',website_url:'https://example.test/',public_description:'Approved public profile',cta_label:'Learn more',source_lead_id:'PRIVATE',agreement_id:'PRIVATE',email:'PRIVATE'};
const payload=(partners=[row])=>({ok:true,partners});
const response=body=>({ok:true,json:async()=>body});
test('native public projection agrees with canonical website placement labels, contact rules and category copy',()=>{
 const browser={window:{},document:{addEventListener(){}},URL};vm.runInNewContext(readFileSync(new URL('../../assets/partner-profile.js',import.meta.url),'utf8'),browser);
 const helper=browser.window.hofPartnerProfile,p=projectCompletionPartner(payload());assert.equal(p.placement,helper.placementLabel(row));assert.equal(p.phone,helper.phoneUrl(row));assert.equal(p.websiteLabel,helper.websiteLabel(row));assert.equal(helper.topWorkflowPremier([row]).id,p.id);
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8'),labels=vm.runInNewContext('('+html.match(/const NOW_WHAT_PARTNER_LABELS = (\{[\s\S]*?\n  \});/)[1]+')');assert.deepEqual(JSON.parse(JSON.stringify(labels)),PARTNER_LABELS);
 assert.doesNotMatch(JSON.stringify(p),/PRIVATE|source_lead|agreement|email/);
});
test('workflow never promotes directory tiers or guesses among multiple Premier placements',()=>{
 assert.equal(projectCompletionPartner(payload([])),null);
 for(const tier of ['premier','founding','core','beta',null])assert.equal(projectCompletionPartner(payload([{...row,placement_tier:tier}])),null);
 assert.throws(()=>projectCompletionPartner(payload([row,{...row,id:'other'}])));
 assert.throws(()=>projectCompletionPartner({ok:false,partners:[row]}));assert.throws(()=>projectCompletionPartner(payload([{...row,id:'invalid'}])));
});
test('approved text remains text, values are bounded and unsafe contact/image URLs are dropped',()=>{
 const p=projectCompletionPartner(payload([{...row,partner_name:'<img onerror=bad>',public_description:'x'.repeat(900),public_headshot_url:'http://example.test/image',logo_url:'https://user:password@example.test/image',website_url:'javascript:bad',public_contact_phone:'tel:bad',cta_label:'Call today'}]));
 assert.equal(p.name,'<img onerror=bad>');assert.equal(p.description.length,600);assert.equal(p.headshot,'');assert.equal(p.logo,'');assert.equal(p.website,'');assert.equal(p.phone,'');assert.equal(p.websiteLabel,'Visit website');
});
test('public GET uses exactly the workflow endpoint without auth, customer data, cookies or referrer',async()=>{
 let calls=0;const p=await loadCompletionPartner({fetchImpl:async(url,options)=>{calls++;assert.equal(url,'https://www.homeofferflow.com/api/fsbo-lead?partner_directory=1&surface=workflow');assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');assert.deepEqual(options.headers,{Accept:'application/json'});assert.equal(options.body,undefined);return response(payload());}});assert.equal(p.id,id);assert.equal(calls,1);
});
test('network/status/JSON and timeout errors are sanitized, with bounded non-aborting transports',async()=>{
 for(const fetchImpl of [async()=>{throw Error('SECRET');},async()=>({ok:false}),async()=>({ok:true,json:async()=>{throw Error('SECRET');}}),()=>new Promise(()=>{})]){
  await assert.rejects(loadCompletionPartner({fetchImpl,timeoutMs:5}),error=>!/SECRET/.test(error.message)&&/unavailable/.test(error.message));
 }
});
test('aborted lookup never starts and late aborted JSON cannot become a public card',async()=>{
 const controller=new AbortController();controller.abort();let calls=0;await assert.rejects(loadCompletionPartner({signal:controller.signal,fetchImpl:async()=>{calls++;return response(payload());}}));assert.equal(calls,0);
 const next=new AbortController();await assert.rejects(loadCompletionPartner({signal:next.signal,fetchImpl:async()=>({ok:true,json:async()=>{next.abort();return payload();}})}));
});
test('only explicit validated contact actions open exactly the approved destination',async()=>{
 const p=projectCompletionPartner(payload()),calls=[];const options={openURL:async url=>calls.push(url)};
 await openCompletionPartnerContact(p,'website',options);await openCompletionPartnerContact(p,'phone',options);assert.deepEqual(calls,['https://example.test/','tel:+12145550123']);
 for(const kind of ['other','email'])await assert.rejects(openCompletionPartnerContact(p,kind,options));
 await assert.rejects(openCompletionPartnerContact({...p,website:'file:///private/secret'},'website',options));assert.equal(calls.length,2);
});
