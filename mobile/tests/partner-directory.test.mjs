import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {projectPartnerDirectory,filterPartnerDirectory,loadPartnerDirectory} from '../src/partners/partner-directory.mjs';
const id=n=>`11111111-1111-4111-8111-${String(n).padStart(12,'0')}`;
const row=(n,more={})=>({id:id(n),partner_type:'title',partner_name:`QA Provider ${n}`,placement_tier:'founding',market_area:'North Texas',is_category_founder:n===1,website_url:'https://example.test',public_contact_name:'QA Representative',public_contact_phone:'+12145550123',private_email:'NEVER_RETURN',agreement_data:'NEVER_RETURN',...more});
const payload=partners=>({ok:true,partners});
test('directory preserves server selection and matches website titles without exposing internal partner fields',()=>{
 const browser={window:{},document:{addEventListener(){}},URL};vm.runInNewContext(readFileSync(new URL('../../assets/partner-profile.js',import.meta.url),'utf8'),browser);
 const rows=[row(1,{placement_tier:'exclusive_market'}),row(2,{placement_tier:'premier'}),row(3)];
 const result=projectPartnerDirectory(payload(rows));assert.deepEqual(result.map(p=>p.id),rows.map(p=>p.id));
 for(let i=0;i<rows.length;i++)assert.equal(result[i].placement,browser.window.hofPartnerProfile.placementLabel(rows[i]));
 assert.doesNotMatch(JSON.stringify(result),/NEVER_RETURN|private_email|agreement_data|beta partner|core partner/i);
 assert.equal(result[0].placement,'Founding Partner · Premier Partner');assert.equal(result[1].placement,'Featured Partner');assert.equal(result[2].placement,'Partner');
});
test('directory refuses duplicates, more than three per category and ambiguous founder/Premier selection',()=>{
 for(const rows of [[row(1),row(1)],[row(1),row(2),row(3),row(4)],[row(1),row(2,{is_category_founder:true})],[row(1,{placement_tier:'exclusive_market'}),row(2,{placement_tier:'exclusive_market'})],[row(1,{id:'bad'})],[row(1,{partner_type:'unapproved'})],[row(1,{placement_tier:'beta'})]])assert.throws(()=>projectPartnerDirectory(payload(rows)));
 assert.deepEqual(projectPartnerDirectory(payload([])),[]);assert.throws(()=>projectPartnerDirectory({ok:false,partners:[]}));
});
test('local search matches all terms in one provider and combines service/market filters',()=>{
 const rows=projectPartnerDirectory(payload([row(1,{partner_name:'Élodie Title'}),row(2,{partner_type:'roofing',market_area:'Sherman'})]));
 assert.equal(filterPartnerDirectory(rows,'ÉLODIE Texas','title').length,1);assert.equal(filterPartnerDirectory(rows,'Élodie Sherman').length,0);assert.equal(filterPartnerDirectory(rows,'Sherman','roofing').length,1);assert.equal(filterPartnerDirectory(rows,'','title').length,1);
});
test('directory GET is public with no account, contact, search or transaction information',async()=>{
 let calls=0;await loadPartnerDirectory({fetchImpl:async(url,options)=>{calls++;assert.equal(url,'https://www.homeofferflow.com/api/fsbo-lead?partner_directory=1&surface=directory');assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.redirect,'error');assert.deepEqual(options.headers,{Accept:'application/json'});assert.equal(options.body,undefined);return {ok:true,json:async()=>payload([row(1)])};}});assert.equal(calls,1);
});
test('failed, stalled and aborted directory lookups are sanitized and late responses cannot succeed',async()=>{
 for(const fetchImpl of [async()=>{throw Error('PRIVATE');},async()=>({ok:false}),async()=>({ok:true,json:async()=>{throw Error('PRIVATE');}}),()=>new Promise(()=>{})])await assert.rejects(loadPartnerDirectory({fetchImpl,timeoutMs:5}),error=>/Try again/.test(error.message)&&!/PRIVATE/.test(error.message));
 const controller=new AbortController();controller.abort();await assert.rejects(loadPartnerDirectory({signal:controller.signal,fetchImpl:()=>assert.fail('must not fetch')}));
 const active=new AbortController();await assert.rejects(loadPartnerDirectory({signal:active.signal,fetchImpl:async()=>({ok:true,json:async()=>{active.abort();return payload([row(1)]);}})}));
});
