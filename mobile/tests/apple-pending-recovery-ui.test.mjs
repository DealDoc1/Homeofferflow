import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createAppleRecovery} from '../src/billing/apple-recovery.mjs';
import {createAppleRecoveryCard} from '../src/billing/apple-recovery-card.mjs';
import {createApplePendingRecovery} from '../src/billing/apple-pending-recovery.mjs';
import {runApplePendingRecoveryAction} from '../src/billing/apple-pending-recovery-action.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const enabled={appleRecoveryAvailable:true,applePendingRecoveryVersion:1,applePendingRecoveryAvailable:true,decision:'checkout_pending'};
const done={phase:'completed',serverConfirmed:true,message:'Purchase confirmed. Your account has been refreshed.'};
const turn=()=>new Promise(done=>setImmediate(done));
const defer=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const uiFor=props=>listingInterviewHost(props,{factory:createAppleRecoveryCard});
const label='Recover interrupted Apple purchase';

test('pending recovery appears only after supported pending discovery, with a separate deliberate tap',async()=>{
 let discovers=0,saved=0,pending=0;
 const ui=uiFor({onLoadOptions:async()=>{discovers++;return enabled;},onRecover:async()=>{saved++;},onRecoverPending:async({onProgress})=>{pending++;onProgress({phase:'confirming',message:'PRIVATE'});return done;}});
 assert.equal(ui.button(label),undefined);assert.equal(discovers,0);
 await ui.button('Check saved Apple subscription').props.onPress();ui.render();assert.equal(discovers,1);assert.equal(saved,0);assert.equal(pending,0);assert.ok(ui.button(label));
 assert.match(ui.text,/No new purchase will be started/);await ui.button(label).props.onPress();ui.render();assert.equal(discovers,2);assert.equal(pending,1);assert.equal(saved,0);assert.equal(ui.button(label),undefined);assert.match(ui.text,/Purchase confirmed/);assert.doesNotMatch(ui.text,/PRIVATE/);ui.unmount();
});

test('old servers, unsupported versions, absent adapters and current/free access do not expose SDK recovery',async()=>{
 for(const changes of [{applePendingRecoveryAvailable:undefined},{applePendingRecoveryVersion:2},{decision:'has_access'},{decision:'eligible'},{appleRecoveryAvailable:false}]){
  let calls=0;const ui=uiFor({onLoadOptions:async()=>({...enabled,...changes}),onRecover:async()=>({environment:'Production',purchaseStarted:false,state:'active',subscription:{status:'free_admin'}}),onRecoverPending:async()=>{calls++;return done;}});
  await ui.button('Check saved Apple subscription').props.onPress();ui.render();assert.equal(ui.button(label),undefined);assert.equal(calls,0);ui.unmount();
 }
 const ui=uiFor({onLoadOptions:async()=>enabled,onRecover:async()=>({environment:'Sandbox',purchaseStarted:false,state:'active',subscription:null})});await ui.button('Check saved Apple subscription').props.onPress();ui.render();assert.equal(ui.button(label),undefined);ui.unmount();
});

test('every recover tap rechecks capability; changed support or newly active access prevents factory creation',async()=>{
 for(const change of [{applePendingRecoveryAvailable:false},{decision:'has_access'}]){
  let options=enabled,calls=0;const ui=uiFor({onLoadOptions:async()=>options,onRecoverPending:async()=>{calls++;return done;}});
  await ui.button('Check saved Apple subscription').props.onPress();ui.render();options={...enabled,...change};await ui.button(label).props.onPress();ui.render();assert.equal(calls,0);assert.equal(ui.button(label),undefined);assert.match(ui.text,/not available to recover/);ui.unmount();
 }
});

test('both controls are single flight, accessible and disabled while recovery runs',async()=>{
 const wait=defer();let calls=0;const ui=uiFor({onLoadOptions:async()=>enabled,onRecoverPending:async()=>{calls++;return wait.promise;}});
 await ui.button('Check saved Apple subscription').props.onPress();ui.render();const press=ui.button(label).props.onPress,work=press();await turn();ui.render();
 assert.equal(ui.button('Recovering interrupted Apple purchase').props.disabled,true);assert.equal(ui.button('Recovering interrupted Apple purchase').props.accessibilityState.busy,true);assert.equal(ui.button('Check saved Apple subscription').props.disabled,true);await press();assert.equal(calls,1);
 wait.resolve(done);await work;ui.render();assert.equal(ui.button('Check saved Apple subscription').props.disabled,false);ui.unmount();
});

test('old controls, account callbacks and profile-disabled controls cannot recover or publish stale messages',async()=>{
 const wait=defer();let calls=0;const ui=uiFor({onLoadOptions:async()=>enabled,onRecoverPending:async()=>{calls++;return wait.promise;}});
 await ui.button('Check saved Apple subscription').props.onPress();ui.render();const old=ui.button(label).props.onPress;
 ui.render({disabled:true});await old();assert.equal(calls,0);ui.render({disabled:false});const work=ui.button(label).props.onPress();await turn();ui.render({onRecoverPending:async()=>done});wait.resolve(done);await work;await old();assert.equal(calls,1);assert.doesNotMatch(ui.text,/Purchase confirmed/);ui.unmount();
});

test('unmount suppresses pending progress and terminal results',async()=>{
 const wait=defer();let progress;const model=createAppleRecovery({loadOptions:async()=>enabled,recoverPending:async({onProgress})=>{progress=onProgress;return wait.promise;}});await model.check();let notices=0;model.subscribe(()=>notices++);
 const work=model.checkPending();await turn();model.dispose();const before=notices;progress({phase:'confirming'});wait.resolve(done);await work;assert.equal(notices,before);assert.equal(model.getSnapshot().pendingAvailable,false);
});

test('unknown private messages and unverified completed results do not claim confirmation',async()=>{
 for(const result of [{phase:'completed',serverConfirmed:false,message:'PRIVATE'},null,{phase:'unknown',message:'PRIVATE'},
  {phase:'confirmed_unfinished',serverConfirmed:false,message:'PRIVATE'}]){
  const model=createAppleRecovery({loadOptions:async()=>enabled,recoverPending:async()=>result});await model.check();assert.equal(await model.checkPending(),false);assert.doesNotMatch(model.getSnapshot().message,/Purchase confirmed|PRIVATE/);model.dispose();
 }
});

test('confirmed unfinished, pending, no-attempt and test outcomes use distinct safe messages',async()=>{
 for(const [result,pattern] of [[{phase:'confirmed_unfinished',serverConfirmed:true},/Purchase confirmed.*Finalization/],
  [{phase:'pending'},/still pending/],[{phase:'no_attempt'},/No open Apple/],
  [{...done,message:'Test purchase checked. Your HomeOfferFlow access is unchanged.'},/Test purchase.*unchanged/],
  [{phase:'recovery_required',restartRequired:true},/Close and reopen/]]){
  const model=createAppleRecovery({loadOptions:async()=>enabled,recoverPending:async()=>result});await model.check();await model.checkPending();assert.match(model.getSnapshot().message,pattern);model.dispose();
 }
});

test('binding cleanup does not block UI on uncancellable native teardown',async()=>{
 const closing=defer();let disposed=0;const snapshot={phase:'recovery_required',serverConfirmed:false};const session={subscribe:()=>()=>{},recover:async()=>false,getSnapshot:()=>snapshot,dispose:()=>{disposed++;return closing.promise;}};
 assert.equal(await runApplePendingRecoveryAction({isCurrent:()=>true,createSession:async()=>session}),snapshot);assert.equal(disposed,1);closing.resolve();
});

test('late cleanup restart warning stays within the same current UI action',async()=>{
 const closing=defer();let current=true;const notices=[],snapshot={...done};const session={subscribe:()=>()=>{},recover:async()=>true,getSnapshot:()=>snapshot,dispose:()=>closing.promise};
 await runApplePendingRecoveryAction({isCurrent:()=>current,createSession:async()=>session,onProgress:value=>notices.push(value)});current=false;snapshot.restartRequired=true;closing.resolve();await turn();assert.deepEqual(notices,[]);
 const model=createAppleRecovery({loadOptions:async()=>enabled,recoverPending:async({onProgress})=>{queueMicrotask(()=>onProgress({...done,restartRequired:true}));return {...done,restartRequired:true};}});await model.check();await model.checkPending();assert.match(model.getSnapshot().message,/Purchase confirmed.*Close and reopen/);model.dispose();
});

test('actual App callback binds account, native SDK recovery, profile refresh and all prop surfaces',async()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');const start=app.indexOf('  const recoverMyApplePendingPurchase=useCallback');const end=app.indexOf('  const loadMyGoogleRecoveryOptions',start);assert.ok(start>0&&end>start);
 const owner='cccccccc-cccc-4ccc-8ccc-cccccccccccc',token='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',intent='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',transaction='20000000000000000';
 const now=Date.now(),events=[];let current=true,profiles=0;
 const sdk={initConnection:async()=>true,endConnection:async()=>true,getPendingTransactionsIOS:async()=>[{id:transaction,transactionId:transaction,productId:'fixture.monthly',store:'apple',storeId:'apple',purchaseState:'purchased',quantity:1,appAccountToken:token,transactionDate:now,purchaseToken:'fictional.transaction.signature'}],finishTransaction:async()=>{assert.equal(profiles,1);events.push('finish');}};
 const callback=vm.runInNewContext(app.slice(start,end)+'\nrecoverMyApplePendingPurchase;',{useCallback:fn=>fn,session:{user:{id:owner}},supabase:{},loadProfile:async()=>{profiles++;},requestGateRef:{current:{captureAccount:value=>{assert.equal(value,owner);return {owner};},isAccountCurrent:account=>account.owner===owner&&current}},runApplePendingRecoveryAction,
  createNativeApplePendingRecovery:async options=>{assert.equal(options.userId,owner);return createApplePendingRecovery({...options,sdk,
   loadContext:async()=>({nativeApplePendingVersion:1,userId:owner,state:'pending',purchaseStarted:false,intentId:intent,requestHash:'c'.repeat(64),appAccountToken:token,environment:'Sandbox',productId:'fixture.monthly',billing:'monthly',createdAt:new Date(now-2000).toISOString(),startedAt:new Date(now-1000).toISOString(),expiresAt:new Date(now-2000+86400000).toISOString()}),
   confirm:async()=>({intentId:intent,environment:'Sandbox',state:'active',confirmationState:'completed',purchaseStarted:false,receiptTransactionId:transaction,verifiedAt:new Date().toISOString()})});}});
 const ui=uiFor({onLoadOptions:async()=>enabled,onRecoverPending:callback});await ui.button('Check saved Apple subscription').props.onPress();ui.render();await ui.button(label).props.onPress();ui.render();assert.deepEqual(events,['finish']);assert.equal(profiles,1);assert.match(ui.text,/Test purchase.*unchanged/);ui.unmount();
 current=false;await assert.rejects(callback({isCurrent:()=>true}),{code:'account_changed'});assert.equal(profiles,1);
 assert.match(app,/<NativeAppleRecoveryCard[^>]*onRecoverPending=\{onRecoverApplePending\}/);assert.match(app,/<ProfileScreen[^>]*onRecoverApplePending=\{onRecoverApplePending\}/);assert.match(app,/onRecoverApplePending=\{recoverMyApplePendingPurchase\}/);
});
