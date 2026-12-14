import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadPacketUsage,projectPacketUsage} from '../src/api/packet-usage.mjs';
import {createPacketUsageCard} from '../src/data/packet-usage-card.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const owner='11111111-1111-4111-8111-111111111111',foreign='22222222-2222-4222-8222-222222222222';
const payload=()=>({billingMonth:'2026-12',used:3,reserved:2,limit:10});
const session=(id=owner)=>({data:{session:{user:{id},access_token:'synthetic-test-token'}}});
const response=(value,status=200)=>({ok:status===200,status,json:async()=>value});
const deferred=()=>{let resolve;return {promise:new Promise(r=>{resolve=r;}),resolve:v=>resolve(v)};};
test('usage adapter reuses the existing authenticated read action with no client account or quota authority',async()=>{
 const calls=[],client={auth:{getSession:async()=>session()}};
 const value=await loadPacketUsage(client,owner,{fetchImpl:async(...args)=>{calls.push(args);return response({...payload(),stripeId:'private-server-field'});}});
 assert.deepEqual(value,{...payload(),remaining:5});assert.equal(calls.length,1);
 const [url,init]=calls[0];assert.equal(url,'https://www.homeofferflow.com/api/submit-feedback');
 assert.equal(init.method,'POST');assert.equal(init.cache,'no-store');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
 const body=JSON.parse(init.body);assert.deepEqual(Object.keys(body).sort(),['action','billingMonth']);assert.equal(body.action,'usage_summary');assert.match(body.billingMonth,/^\d{4}-\d{2}$/);
 assert.equal(init.headers.Authorization,'Bearer synthetic-test-token');
});
test('totals retain reserved capacity, clamp exhausted allowances and trust the returned server month',()=>{
 assert.equal(projectPacketUsage({...payload(),used:10}).remaining,0);
 assert.equal(projectPacketUsage({...payload(),used:12}).remaining,0);
 assert.equal(projectPacketUsage({...payload(),limit:0}).remaining,0);
 assert.equal(projectPacketUsage({...payload(),billingMonth:'2027-01'}).billingMonth,'2027-01');
 for(const patch of [{used:true},{reserved:-1},{limit:10001},{used:0.5},{reserved:NaN},{limit:'10'},{used:Number.MAX_SAFE_INTEGER+1},{billingMonth:'2026-13'},{billingMonth:'0000-01'}])assert.throws(()=>projectPacketUsage({...payload(),...patch}));
});
test('foreign or expired sign-in and late account changes cannot return usage',async()=>{
 let calls=0;await assert.rejects(loadPacketUsage({auth:{getSession:async()=>session(foreign)}},owner,{fetchImpl:async()=>{calls++;}}),{code:'account_changed'});assert.equal(calls,0);
 await assert.rejects(loadPacketUsage({auth:{getSession:async()=>({data:{session:null}})}},owner),{code:'session_expired'});
 let current=true;const wait=deferred();const work=loadPacketUsage({auth:{getSession:async()=>session()}},owner,{isCurrent:()=>current,fetchImpl:()=>wait.promise});
 await new Promise(r=>setImmediate(r));current=false;wait.resolve(response(payload()));await assert.rejects(work,{code:'account_changed'});
});
test('one whole-request deadline bounds noncancellable auth/body and safe errors hide provider diagnostics',async()=>{
 const client={auth:{getSession:async()=>session()}};
 for(const fetchImpl of [async()=>{throw Error('private-key-provider-diagnostics');},async()=>response({error:'private-provider-body'},503),async()=>response({...payload(),used:'3'})])await assert.rejects(loadPacketUsage(client,owner,{fetchImpl}),e=>e.code==='packet_usage_unavailable'&&!e.message.includes('private'));
 let calls=0;await assert.rejects(loadPacketUsage(client,owner,{timeoutMs:5,fetchImpl:async()=>{calls++;return new Promise(()=>{});}}),{code:'packet_usage_unavailable'});assert.equal(calls,1);
 await assert.rejects(loadPacketUsage({auth:{getSession:()=>new Promise(()=>{})}},owner,{timeoutMs:5}),{code:'packet_usage_unavailable'});
});
test('native allowance card loads only on demand, suppresses duplicate taps and shows exact server totals',async()=>{
 let calls=0;const wait=deferred();const ui=listingInterviewHost({onLoad:()=>{calls++;return wait.promise;}},{factory:createPacketUsageCard});
 assert.equal(calls,0);const button=ui.button('Check packet allowance');const work=button.props.onPress();button.props.onPress();assert.equal(calls,1);
 ui.render();assert.equal(ui.button('Checking packet allowance').props.disabled,true);
 wait.resolve(projectPacketUsage(payload()));await work;ui.render();assert.match(ui.text,/3 generated · 2 reserved · 10 monthly allowance/);assert.match(ui.text,/5 packets remaining/);assert.match(ui.text,/2026-12 \(UTC\)/);ui.unmount();
});
test('failed refresh labels retained usage stale and cannot expose error diagnostics',async()=>{
 let calls=0;const ui=listingInterviewHost({onLoad:async()=>{if(calls++)throw Error('provider secret');return projectPacketUsage(payload());}},{factory:createPacketUsageCard});
 await ui.button('Check packet allowance').props.onPress();ui.render();await ui.button('Refresh packet allowance').props.onPress();ui.render();
 assert.match(ui.text,/5 packets remaining/);assert.match(ui.text,/last checked totals/);assert.doesNotMatch(ui.text,/provider secret/);ui.unmount();
});
test('replacement callback and unmount discard prior usage and late replies',async()=>{
 const wait=deferred(),first=()=>wait.promise;let nextCalls=0;
 const ui=listingInterviewHost({onLoad:first},{factory:createPacketUsageCard});const old=ui.button('Check packet allowance').props.onPress;const work=old();
 ui.render({onLoad:async()=>{nextCalls++;return projectPacketUsage({...payload(),used:1});}});
 wait.resolve(projectPacketUsage(payload()));await work;old();ui.render();assert.doesNotMatch(ui.text,/5 packets remaining/);assert.equal(nextCalls,0);
 const next=ui.button('Check packet allowance').props.onPress;ui.unmount();await next();assert.equal(nextCalls,0);
});
test('Profile/root wire native usage without changing the billing-management boundary',()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');assert.match(app,/<NativePacketUsageCard key=\{workspace.account.userId\} onLoad=\{onLoadPacketUsage\}/);
 assert.match(app,/onLoadPacketUsage=\{loadMyPacketUsage\}/);assert.match(app,/onLoadPacketUsage=\{onLoadPacketUsage\}/);
 assert.match(app,/loadPacketUsage\(supabase,userId,\{isCurrent:\(\)=>requestGateRef.current.isAccountCurrent\(account\)/);
 assert.doesNotMatch(readFileSync(new URL('../src/data/packet-usage-card.mjs',import.meta.url),'utf8'),/Linking|openURL|WebView/);
});
