import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {loadBillingCancellation,confirmBillingCancellation,projectCancellationPreview,projectCancellationResult,cancellationReviewProof} from '../src/api/billing-cancellation.mjs';
import {createBillingCancellation} from '../src/billing/billing-cancellation.mjs';
import {createBillingCancellationCard} from '../src/billing/billing-cancellation-card.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const user='11111111-1111-4111-8111-111111111111';
const client={auth:{getSession:async()=>({data:{session:{access_token:'fictional',user:{id:user}}}})}};
const seconds=()=>Math.floor(Date.now()/1000),stamp=n=>new Date(n*1000).toISOString().replace('.000Z','Z');
function fixture(){
 const now=seconds(),proof={version:2,ownerHash:'a'.repeat(64),identityHash:'b'.repeat(64),detailsHash:'c'.repeat(64),termsHash:'d'.repeat(64),nonce:'e'.repeat(32),issuedAt:now,expiresAt:now+600,periodEnd:now+86400};
 return {nativeBillingCancellationVersion:1,userId:user,available:true,state:'eligible',subscriptionStatus:'active',reason:null,contextHash:proof.identityHash,periodEnd:stamp(proof.periodEnd),trialEnd:null,cancellationDate:stamp(proof.periodEnd),eligibleForCancellation:true,mutationSupported:true,nativeBillingCancellationWriteVersion:1,reviewReceipt:Buffer.from(JSON.stringify(proof)).toString('base64url')+'.'+'f'.repeat(43),reviewExpiresAt:stamp(proof.expiresAt)};
}
const review=()=>projectCancellationPreview(fixture(),user);
const result=(r,outcome='scheduled')=>({nativeBillingCancellationWriteVersion:1,userId:user,requestId:cancellationReviewProof(r.reviewReceipt).requestId,outcome,current:{state:outcome==='unconfirmed'?'eligible':'scheduled',subscriptionStatus:'active',reason:outcome==='unconfirmed'?null:'already_scheduled',contextHash:r.contextHash,periodEnd:r.periodEnd,trialEnd:null,cancellationDate:r.periodEnd}});
const response=(body,status=200)=>({status,ok:status>=200&&status<300,json:async()=>body});
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
test('native adapter interoperates with actual preview and PUT/shared coordinator without external services',async()=>{
 const calls=[];
 const fetchImpl=async(url,options)=>{
  const path=new URL(url);const reply=JSON.parse(execFileSync('python3',[new URL('./helpers/billing-cancellation-bridge.py',import.meta.url).pathname],{input:JSON.stringify({path:path.pathname+path.search,method:options.method,body:options.body,authorization:options.headers.Authorization}),encoding:'utf8'}));
  calls.push({url,options,reply});return response(reply.body,reply.status);
 };
 const r=await loadBillingCancellation(client,user,{fetchImpl});assert.equal(r.state,'eligible');
 const value=await confirmBillingCancellation(client,user,r,{fetchImpl});assert.equal(value.outcome,'scheduled');
 assert.deepEqual(calls.map(c=>c.options.method),['GET','PUT']);assert.equal(calls[1].reply.claims,1);assert.equal(calls[1].reply.updates,1);
 assert.deepEqual(Object.keys(JSON.parse(calls[1].options.body)).sort(),['action','confirmed','nativeBillingCancellationWriteVersion','reviewReceipt'].sort());
 assert.equal(calls[1].options.redirect,'error');assert.equal(calls[1].options.credentials,'omit');
});
test('preview rejects old servers, foreign accounts and inconsistent capability, receipt, dates and states',()=>{
 assert.throws(()=>projectCancellationPreview({ok:true},user),{code:'billing_cancellation_server_version'});
 for(const change of [{userId:'foreign'},{mutationSupported:false},{available:false},{eligibleForCancellation:false},{periodEnd:'2026-02-30T00:00:00Z'},{reviewReceipt:'x.y'},{contextHash:'c'.repeat(64)},{reviewExpiresAt:stamp(seconds()+500)},{state:'unknown'}])assert.throws(()=>projectCancellationPreview({...fixture(),...change},user));
});
test('disabled and older read-only capability remain harmless',async()=>{
 const value={...fixture(),available:false,state:'unavailable',reason:'disabled',subscriptionStatus:null,contextHash:null,periodEnd:null,trialEnd:null,cancellationDate:null,eligibleForCancellation:false,mutationSupported:false,nativeBillingCancellationWriteVersion:null,reviewReceipt:null,reviewExpiresAt:null};
 assert.equal((await loadBillingCancellation(client,user,{fetchImpl:async()=>response(value)})).available,false);
 let calls=0;await assert.rejects(confirmBillingCancellation(client,user,{...review(),mutationSupported:false},{fetchImpl:async()=>{calls++;}}));assert.equal(calls,0);
});
test('PUT never retries auth or private failures; timeouts bound auth/fetch/body and do not promise failure of cancellation',async()=>{
 for(const fetchImpl of [async()=>response({},401),async()=>{throw Error('PRIVATE');},async()=>response({error:'PRIVATE'},503)]){
  let calls=0;await assert.rejects(confirmBillingCancellation(client,user,review(),{fetchImpl:async(...args)=>{calls++;return fetchImpl(...args);}}),error=>!error.message.includes('PRIVATE'));assert.equal(calls,1);
 }
 for(const [auth,fetchImpl] of [[{getSession:()=>new Promise(()=>{})},async()=>response({})],[client.auth,()=>new Promise(()=>{})],[client.auth,async()=>({status:200,json:()=>new Promise(()=>{})})]])await assert.rejects(confirmBillingCancellation({auth},user,review(),{timeoutMs:5,fetchImpl}));
});
test('result must match owner, request, period and actual scheduled state; 202 remains unconfirmed',()=>{
 const r=review();assert.equal(projectCancellationResult(result(r,'unconfirmed'),user,r,202).outcome,'unconfirmed');
 for(const change of [{userId:'foreign'},{requestId:'a'.repeat(32)},{outcome:'refunded'},{current:null},{current:{...result(r).current,cancellationDate:stamp(seconds()+1000)}},{current:{...result(r).current,contextHash:'a'.repeat(64)}}])assert.throws(()=>projectCancellationResult({...result(r),...change},user,r,200));
 assert.throws(()=>projectCancellationResult(result(r,'unconfirmed'),user,r,200));
});
test('expired or future reviews and changed auth/context cannot reach mutation; late account replies are discarded',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return response({});};
 await assert.rejects(confirmBillingCancellation(client,user,{...review(),reviewExpiresAt:stamp(seconds()-1)},{fetchImpl}));
 await assert.rejects(confirmBillingCancellation({auth:{getSession:async()=>({data:{session:{user:{id:'foreign'},access_token:'fictional'}}})}},user,review(),{fetchImpl}));assert.equal(calls,0);
 const wait=deferred();let current=true;const r=review(),work=confirmBillingCancellation(client,user,r,{isCurrent:()=>current,fetchImpl:()=>wait.promise});await new Promise(r=>setImmediate(r));current=false;wait.resolve(response(result(r)));await assert.rejects(work,{code:'account_changed'});
});
test('adapter snapshots review before awaiting auth, preventing caller edits from changing submitted consent',async()=>{
 const wait=deferred(),r=review(),original=r.reviewReceipt;let authCalls=0,sent;
 const work=confirmBillingCancellation({auth:{getSession:()=>++authCalls===1?wait.promise:client.auth.getSession()}},user,r,{fetchImpl:async(_,options)=>{sent=JSON.parse(options.body);return response(result({...r,reviewReceipt:original}));}});
 r.reviewReceipt='changed';wait.resolve(await client.auth.getSession());await work;assert.equal(sent.reviewReceipt,original);
});
test('model requires current checked review, single-flights and consumes before awaiting confirmation',async()=>{
 const r=review(),wait=deferred();let calls=0;const model=createBillingCancellation({load:async()=>r,confirm:()=>{calls++;return wait.promise;}});
 await model.open();assert.equal(await model.submit(r.reviewReceipt),false);model.accept(r.reviewReceipt,true);
 const work=model.submit(r.reviewReceipt);assert.equal(model.getSnapshot().review.reviewReceipt,null);assert.equal(await model.submit(r.reviewReceipt),false);assert.equal(calls,1);
 wait.resolve({outcome:'scheduled',current:result(r).current});assert.equal(await work,true);assert.match(model.getSnapshot().message,/scheduled/);assert.equal(await model.submit(r.reviewReceipt),false);model.dispose();
});
test('uncertain mutation requires status check and fresh consent; errors never auto-retry',async()=>{
 let loads=0,confirms=0;const r=review();const model=createBillingCancellation({load:async()=>{loads++;return r;},confirm:async()=>{confirms++;throw Error('PRIVATE');}});
 await model.open();model.accept(r.reviewReceipt,true);await model.submit(r.reviewReceipt);assert.match(model.getSnapshot().error,/may have taken effect/);assert.equal(confirms,1);assert.equal(loads,1);
 await model.refresh();assert.equal(model.getSnapshot().accepted,false);assert.equal(await model.submit(r.reviewReceipt),false);model.dispose();
});
test('expired and stale receipts, hide/reopen and disposed controls cannot mutate',async()=>{
 const r=review(),wait=deferred();let confirms=0,loads=0;const model=createBillingCancellation({load:()=>++loads===1?wait.promise:Promise.resolve(r),confirm:async()=>{confirms++;},now:()=>Date.parse(r.reviewExpiresAt)+1});
 const old=model.open();model.hide();await model.open();wait.resolve({...r,state:'ended'});await old;assert.equal(model.getSnapshot().review.state,'eligible');model.accept('wrong',true);assert.equal(model.getSnapshot().accepted,false);
 model.accept(r.reviewReceipt,true);assert.equal(await model.submit(r.reviewReceipt),false);assert.match(model.getSnapshot().error,/expired/);assert.equal(confirms,0);model.dispose();await model.open();assert.equal(loads,2);
});
test('actual Profile control requires consent and renders uncertain/scheduled results without browser navigation',async()=>{
 const r=review();let confirms=0;const ui=listingInterviewHost({onLoad:async()=>r,onConfirm:async()=>{confirms++;return {outcome:'scheduled',current:result(r).current};}},{factory:createBillingCancellationCard});
 assert.equal(ui.text.includes('Current period'),false);await ui.button('Review subscription renewal').props.onPress();ui.render();assert.match(ui.text,/unpaid invoices/);assert.equal(ui.button('Confirm end-of-period cancellation').props.disabled,true);
 ui.button('I want to cancel at the end of this period').props.onPress();ui.render();await ui.button('Confirm end-of-period cancellation').props.onPress();ui.render();assert.equal(confirms,1);assert.match(ui.text,/Cancellation is scheduled/);assert.equal(ui.button('Confirm end-of-period cancellation'),undefined);ui.unmount();
});
test('replacement callbacks and unmount suppress stale confirmation controls and late replies',async()=>{
 const r=review(),wait=deferred();let calls=0;const ui=listingInterviewHost({onLoad:async()=>r,onConfirm:()=>{calls++;return wait.promise;}},{factory:createBillingCancellationCard});
 await ui.button('Review subscription renewal').props.onPress();ui.render();ui.button('I want to cancel at the end of this period').props.onPress();ui.render();const old=ui.button('Confirm end-of-period cancellation').props.onPress;
 ui.render({onLoad:async()=>({...r,state:'ended'})});await old();assert.equal(calls,0);
 const open=ui.button('Review subscription renewal').props.onPress;ui.unmount();await open();assert.equal(calls,0);
});
test('actual card keeps unconfirmed status honest and requires a fresh unchecked review',async()=>{
 const r=review();let loads=0;
 const ui=listingInterviewHost({onLoad:async()=>{loads++;return r;},onConfirm:async()=>({outcome:'unconfirmed',current:result(r,'unconfirmed').current})},{factory:createBillingCancellationCard});
 await ui.button('Review subscription renewal').props.onPress();ui.render();ui.button('I want to cancel at the end of this period').props.onPress();ui.render();await ui.button('Confirm end-of-period cancellation').props.onPress();ui.render();
 assert.match(ui.text,/could not be confirmed/);assert.doesNotMatch(ui.text,/Cancellation is scheduled/);assert.equal(ui.button('Confirm end-of-period cancellation'),undefined);assert.equal(loads,1);
 await ui.button('Check latest renewal status').props.onPress();ui.render();assert.equal(loads,2);assert.equal(ui.button('Confirm end-of-period cancellation').props.disabled,true);ui.unmount();
});
test('hide during a mutation clears private capability and suppresses late certainty on a reopened view',async()=>{
 const r=review(),wait=deferred();const model=createBillingCancellation({load:async()=>r,confirm:()=>wait.promise});
 await model.open();model.accept(r.reviewReceipt,true);const work=model.submit(r.reviewReceipt);model.hide();await model.open();
 wait.resolve({outcome:'scheduled',current:result(r).current});assert.equal(await work,false);assert.equal(model.getSnapshot().review.state,'eligible');assert.equal(model.getSnapshot().message,'');assert.equal(model.getSnapshot().accepted,false);model.dispose();
});
test('actual renewal card displays disabled, no subscription, managed and ended states without consent',async()=>{
 for(const [state,copy] of [['unavailable',/not available yet/],['no_subscription',/No subscription/],['not_eligible',/individual review/],['ended',/has ended/]]){
  const ui=listingInterviewHost({onLoad:async()=>({...review(),state,reviewReceipt:null,mutationSupported:false}),onConfirm:async()=>assert.fail('Unexpected mutation')},{factory:createBillingCancellationCard});
  await ui.button('Review subscription renewal').props.onPress();ui.render();assert.match(ui.text,copy);assert.equal(ui.button('Confirm end-of-period cancellation'),undefined);ui.unmount();
 }
});
test('root Profile wiring and data inventory include native reads/writes with no browser in renewal card',()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');assert.match(app,/<NativeBillingCancellationCard key=\{workspace.account.userId\} onLoad=\{onLoadBillingCancellation\} onConfirm=\{onConfirmBillingCancellation\}/);
 assert.match(app,/onLoadBillingCancellation=\{loadMyBillingCancellation\}/);assert.match(app,/onConfirmBillingCancellation=\{confirmMyBillingCancellation\}/);
 assert.doesNotMatch(readFileSync(new URL('../src/billing/billing-cancellation-card.mjs',import.meta.url),'utf8'),/Linking|openURL|WebView/);
});
