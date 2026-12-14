import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {loadBillingHistory,projectBillingHistory} from '../src/api/billing-history.mjs';
import {createBillingHistory,formatInvoiceAmount} from '../src/billing/billing-history.mjs';
import {createBillingHistoryCard} from '../src/billing/billing-history-card.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const user='11111111-1111-4111-8111-111111111111';
const session=(id=user)=>({data:{session:{user:{id},access_token:'fictional'}}});
const client={auth:{getSession:async()=>session()}};
const invoice=(n=1)=>({invoiceId:'in_fixture'+n,number:'Invoice '+n,amountPaid:2499,currency:'usd',createdAt:'2026-12-08T00:00:00Z',paidAt:'2026-12-08T00:00:00Z'});
const page=(rows=[invoice()],more=false)=>({nativeBillingHistoryVersion:1,userId:user,invoices:rows,hasBillingProfile:true,hasMore:more,nextCursor:more?rows.at(-1)?.invoiceId:null});
const response=(body,status=200)=>({ok:status===200,status,json:async()=>body});
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
test('actual native adapter interoperates with actual authenticated GET handler and paged shared service',async()=>{
 const calls=[];const fetchImpl=async(url,options)=>{
  calls.push({url,options});assert.equal(options.method,'GET');assert.equal(options.body,undefined);
  const parsed=new URL(url);const result=JSON.parse(execFileSync('python3',[new URL('./helpers/billing-history-bridge.py',import.meta.url).pathname],{input:JSON.stringify({path:parsed.pathname+parsed.search,authorization:options.headers.Authorization}),encoding:'utf8'}));
  return response(result.body,result.status);
 };
 const first=await loadBillingHistory(client,user,{fetchImpl});assert.equal(first.invoices.length,2);assert.equal(first.nextCursor,'in_fixture2');assert.doesNotMatch(JSON.stringify(first),/private|cus_/);
 const second=await loadBillingHistory(client,user,{fetchImpl,cursor:first.nextCursor});assert.equal(second.invoices[0].invoiceId,'in_fixture3');assert.equal(second.hasMore,false);
 assert.equal(calls.length,2);assert.equal(new URL(calls[1].url).searchParams.get('cursor'),'in_fixture2');assert.equal(calls[0].options.cache,'no-store');assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.redirect,'error');
});
test('an old server receives only a harmless health GET; no POST or portal-session fallback',async()=>{
 const methods=[];await assert.rejects(loadBillingHistory(client,user,{fetchImpl:async(_,init)=>{methods.push(init.method);return response({ok:true,route:'create-billing-portal'});}}),{code:'billing_history_server_version'});assert.deepEqual(methods,['GET']);
});
test('projection rejects foreign accounts, versions, malformed amounts/dates and pagination authority',()=>{
 const first=projectBillingHistory(page(),user);assert.equal(first.invoices[0].amountPaid,2499);
 for(const value of [{...page(),userId:'foreign'},{...page(),nativeBillingHistoryVersion:true},{...page(),hasMore:true,nextCursor:'in_other'},{...page(),hasBillingProfile:false},page(Array.from({length:11},(_,i)=>invoice(i))),page([invoice(),invoice()]),page([{...invoice(),amountPaid:true}]),page([{...invoice(),paidAt:'2026-02-30T00:00:00Z'}]),page([{...invoice(),createdAt:'2026-12-08'}]),page([{...invoice(),currency:'usd\n'}]),page([{...invoice(),number:'secret\nheader'}]),page([{...invoice(),invoiceId:'in_fixture1\n'}])])assert.throws(()=>projectBillingHistory(value,user));
 assert.throws(()=>projectBillingHistory(page(),user,'in_fixture1'));
 assert.deepEqual(projectBillingHistory({...page([]),hasBillingProfile:false},user).invoices,[]);
});
test('invalid cursors and stale or foreign sign-in fail before billing transport',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return response(page());};
 await assert.rejects(loadBillingHistory(client,user,{cursor:'in_bad/escape',fetchImpl}));
 await assert.rejects(loadBillingHistory(client,user,{cursor:'in_bad\n',fetchImpl}));
 await assert.rejects(loadBillingHistory({auth:{getSession:async()=>session('foreign')}},user,{fetchImpl}),{code:'account_changed'});
 await assert.rejects(loadBillingHistory(client,user,{isCurrent:()=>false,fetchImpl}),{code:'account_changed'});assert.equal(calls,0);
});
test('late results, hung auth and private service errors remain bounded and private',async()=>{
 let current=true;const wait=deferred();const work=loadBillingHistory(client,user,{isCurrent:()=>current,fetchImpl:()=>wait.promise});await new Promise(r=>setImmediate(r));current=false;wait.resolve(response(page()));await assert.rejects(work,{code:'account_changed'});
 for(const fetchImpl of [async()=>{throw Error('private-stripe-credential');},async()=>response({error:'private-stripe-data'},503)])await assert.rejects(loadBillingHistory(client,user,{fetchImpl}),error=>error.code==='billing_history_unavailable'&&!error.message.includes('private'));
 await assert.rejects(loadBillingHistory({auth:{getSession:()=>new Promise(()=>{})}},user,{timeoutMs:5}),{code:'billing_history_unavailable'});
 await assert.rejects(loadBillingHistory(client,user,{timeoutMs:5,fetchImpl:async()=>({ok:true,status:200,json:()=>new Promise(()=>{})})}),{code:'billing_history_unavailable'});
});
test('currency presentation preserves exact minor units including Stripe special cases',()=>{
 for(const [amount,currency,expected] of [[2499,'usd','USD 24.99'],[0,'usd','USD 0.00'],[500,'jpy','JPY 500'],[500,'isk','ISK 5.00'],[500,'ugx','UGX 5.00'],[1045,'huf','HUF 10.45'],[80045,'twd','TWD 800.45'],[9007199254740991,'usd','USD 90,071,992,547,409.91']])assert.equal(formatInvoiceAmount(amount,currency),expected);
});
test('history model single-flights, appends older pages and refresh replaces the snapshot',async()=>{
 const calls=[],wait=deferred();const model=createBillingHistory({load:options=>{calls.push(options);return calls.length===1?wait.promise:Promise.resolve(projectBillingHistory(page([invoice(calls.length)],calls.length===2),user));}});
 const work=model.open();await model.open();assert.equal(calls.length,1);wait.resolve(projectBillingHistory(page([invoice()],true),user));await work;
 await model.older();assert.equal(calls[1].cursor,'in_fixture1');assert.deepEqual(model.getSnapshot().invoices.map(r=>r.invoiceId),['in_fixture1','in_fixture2']);
 await model.refresh();assert.equal(calls[2].cursor,null);assert.deepEqual(model.getSnapshot().invoices.map(r=>r.invoiceId),['in_fixture3']);model.dispose();
});
test('paging overlap fails without corrupting visible history; failed refresh labels last loaded data',async()=>{
 let calls=0;const model=createBillingHistory({load:async()=>{if(++calls===3)throw Error('private');return projectBillingHistory(page([invoice()],true),user);}});
 await model.open();assert.equal(await model.older(),false);assert.equal(model.getSnapshot().invoices.length,1);assert.match(model.getSnapshot().error,/Older invoices/);
 await model.refresh();assert.match(model.getSnapshot().error,/last loaded/);assert.doesNotMatch(model.getSnapshot().error,/private/);model.dispose();
});
test('hiding clears private data and stale requests cannot overwrite a reopened view',async()=>{
 const wait=deferred();let calls=0;const model=createBillingHistory({load:()=>++calls===1?wait.promise:Promise.resolve(projectBillingHistory(page([invoice(2)]),user))});
 const old=model.open();model.hide();assert.equal(model.getSnapshot().invoices.length,0);await model.open();wait.resolve(projectBillingHistory(page(),user));await old;
 assert.equal(model.getSnapshot().invoices[0].invoiceId,'in_fixture2');assert.equal(model.getSnapshot().busy,false);model.dispose();assert.equal(model.getSnapshot().invoices.length,0);
});
test('actual Profile card opens/paginates/hides natively without a mount request',async()=>{
 const calls=[];const ui=listingInterviewHost({onLoad:async({cursor})=>{calls.push(cursor);return projectBillingHistory(page([invoice(cursor?2:1)],!cursor),user);}},{factory:createBillingHistoryCard});
 assert.equal(calls.length,0);await ui.button('View paid invoice history').props.onPress();ui.render();assert.match(ui.text,/USD 24.99/);assert.match(ui.text,/Dec 8, 2026 \(UTC\)/);assert.match(ui.text,/refunds or credits/);
 await ui.button('Load older paid invoices').props.onPress();ui.render();assert.match(ui.text,/Invoice 2/);assert.deepEqual(calls,[null,'in_fixture1']);
 ui.button('Hide invoice history').props.onPress();ui.render();assert.doesNotMatch(ui.text,/Invoice 1|USD 24.99/);assert.ok(ui.button('View paid invoice history'));ui.unmount();
});
test('native empty/profile-missing states and failed refresh remain honest',async()=>{
 for(const profile of [true,false]){const ui=listingInterviewHost({onLoad:async()=>({...projectBillingHistory(page([]),user),hasBillingProfile:profile})},{factory:createBillingHistoryCard});await ui.button('View paid invoice history').props.onPress();ui.render();assert.match(ui.text,profile?/No paid invoices/:/No billing profile/);ui.unmount();}
});
test('replacement loader and unmount invalidate buttons and late private responses',async()=>{
 const wait=deferred();const ui=listingInterviewHost({onLoad:()=>wait.promise},{factory:createBillingHistoryCard});const old=ui.button('View paid invoice history').props.onPress;const work=old();
 let calls=0;ui.render({onLoad:async()=>{calls++;return projectBillingHistory(page([invoice(2)]),user);}});old();wait.resolve(projectBillingHistory(page(),user));await work;ui.render();assert.equal(calls,0);assert.doesNotMatch(ui.text,/Invoice 1|USD/);
 const next=ui.button('View paid invoice history').props.onPress;ui.unmount();await next();assert.equal(calls,0);
});
test('root/Profile wire owned native billing reads without opening a browser',()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');assert.match(app,/<NativeBillingHistoryCard key=\{workspace.account.userId\} onLoad=\{onLoadBillingHistory\}/);assert.match(app,/onLoadBillingHistory=\{loadMyBillingHistory\}/);assert.match(app,/onLoadBillingHistory=\{onLoadBillingHistory\}/);
 assert.doesNotMatch(readFileSync(new URL('../src/billing/billing-history-card.mjs',import.meta.url),'utf8'),/Linking|openURL|WebView/);
});
