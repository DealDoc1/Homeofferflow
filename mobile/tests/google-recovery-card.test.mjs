import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createGoogleRecovery} from '../src/billing/google-recovery.mjs';
import {createGoogleRecoveryCard} from '../src/billing/google-recovery-card.mjs';
import {listingInterviewHost} from './helpers/listing-interview-host.mjs';
const enabled={googleRecoveryAvailable:true};
const result=(environment='Production',status='active')=>({environment,state:'active',purchaseStarted:false,subscription:status?{status}:null});
const deferred=()=>{let resolve;return {promise:new Promise(r=>resolve=r),resolve:value=>resolve(value)};};
test('no recovery or discovery request occurs on mount; only deliberate button checks server capability',async()=>{
 let discovery=0,recoveries=0;
 const ui=listingInterviewHost({onLoadOptions:async()=>{discovery++;return {};},onRecover:async()=>{recoveries++;return result();}},{factory:createGoogleRecoveryCard});
 assert.equal(discovery,0);assert.equal(recoveries,0);
 await ui.button('Check saved Google Play subscription').props.onPress();ui.render();
 assert.equal(discovery,1);assert.equal(recoveries,0);assert.match(ui.text,/not available yet/);assert.match(ui.text,/does not start a purchase/);ui.unmount();
});
test('explicit capability is checked on every attempt and calls stay inside native callbacks',async()=>{
 const order=[],ui=listingInterviewHost({onLoadOptions:async()=>{order.push('discover');return enabled;},onRecover:async()=>{order.push('recover');return result();}},{factory:createGoogleRecoveryCard});
 await ui.button('Check saved Google Play subscription').props.onPress();ui.render();
 assert.deepEqual(order,['discover','recover']);assert.match(ui.text,/access confirmed/);
 await ui.button('Check saved Google Play subscription').props.onPress();assert.deepEqual(order,['discover','recover','discover','recover']);ui.unmount();
});
test('Sandbox and inactive/missing access never show paid access confirmation',async()=>{
 for(const value of [result('Sandbox'),result('Production',null),result('Production','canceled')]){
  const model=createGoogleRecovery({loadOptions:async()=>enabled,recover:async()=>value});await model.check();
  assert.doesNotMatch(model.getSnapshot().message,/access confirmed/);
  assert.match(model.getSnapshot().message,value.environment==='Sandbox'?/unchanged/:/No active access/);model.dispose();
 }
});
test('button busy state and model single flight prevent duplicate provider verification',async()=>{
 const wait=deferred();let calls=0;
 const ui=listingInterviewHost({onLoadOptions:async()=>enabled,onRecover:async()=>{calls++;return wait.promise;}},{factory:createGoogleRecoveryCard});
 const press=ui.button('Check saved Google Play subscription').props.onPress,work=press();await new Promise(r=>setImmediate(r));ui.render();
 assert.equal(ui.button('Checking saved subscription').props.disabled,true);assert.equal(calls,1);await press();assert.equal(calls,1);
 wait.resolve(result());await work;ui.render();assert.equal(ui.button('Check saved Google Play subscription').props.disabled,false);ui.unmount();
});
test('private errors, unsupported and incomplete replies remain sanitized and never retry automatically',async()=>{
 for(const value of [undefined,{...result(),purchaseStarted:true},{...result(),environment:'bad'},{...result(),subscription:{}}]){
  let count=0;const model=createGoogleRecovery({loadOptions:async()=>enabled,recover:async()=>{count++;return value;}});assert.equal(await model.check(),false);
  assert.match(model.getSnapshot().message,/could not be checked/);assert.equal(count,1);model.dispose();
 }
 for(const code of ['session_expired','google_recovery_limited','google_recovery_unmatched','native_purchase_eligibility_server_version','google_recovery_server_version','unknown']){
  const model=createGoogleRecovery({loadOptions:async()=>enabled,recover:async()=>{throw Object.assign(Error('PRIVATE'),{code});}});await model.check();
  assert.doesNotMatch(model.getSnapshot().message,/PRIVATE/);assert.equal(model.getSnapshot().busy,false);model.dispose();
 }
});
test('replacement account callbacks, unmount and disabled profile edits invalidate old controls and late results',async()=>{
 const wait=deferred();let calls=0;
 const ui=listingInterviewHost({onLoadOptions:()=>wait.promise,onRecover:async()=>{calls++;return result();}},{factory:createGoogleRecoveryCard});
 const old=ui.button('Check saved Google Play subscription').props.onPress,work=old();
 ui.render({onLoadOptions:async()=>enabled});wait.resolve(enabled);await work;await old();assert.equal(calls,0);
 const next=ui.button('Check saved Google Play subscription').props.onPress;ui.render({disabled:true});await next();assert.equal(calls,0);
 ui.unmount();await next();assert.equal(calls,0);
});
test('late recovery result after disposal cannot retain a success or notify a replacement view',async()=>{
 const wait=deferred(),model=createGoogleRecovery({loadOptions:async()=>enabled,recover:()=>wait.promise});let notified=0;
 model.subscribe(()=>notified++);const work=model.check();await new Promise(r=>setImmediate(r));model.dispose();const before=notified;
 wait.resolve(result());await work;assert.equal(notified,before);assert.deepEqual(model.getSnapshot(),{busy:false,message:''});
});
test('Profile and root wire Android-only owned recovery and refresh the shared workspace without browser routing',()=>{
 const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
 assert.match(app,/Platform.OS === 'android' && <NativeGoogleRecoveryCard key=\{workspace.account.userId\}/);
 assert.match(app,/onLoadGoogleRecoveryOptions=\{loadMyGoogleRecoveryOptions\} onRecoverGooglePurchase=\{recoverMyGooglePurchase\}/);
 assert.match(app,/onLoadGoogleRecoveryOptions=\{onLoadGoogleRecoveryOptions\} onRecoverGooglePurchase=\{onRecoverGooglePurchase\}/);
 assert.match(app,/recoverGooglePurchase\(supabase,userId,\{isCurrent:current\}\)/);assert.match(app,/await loadProfile\(\);\s+if\(!current\(\)\)/);
 assert.doesNotMatch(readFileSync(new URL('../src/billing/google-recovery-card.mjs',import.meta.url),'utf8'),/Linking|openURL|WebView/);
});

test('starting a profile edit during discovery invalidates pending recovery and reenable gets a fresh model',async()=>{
 const wait=deferred();let calls=0;
 const ui=listingInterviewHost({onLoadOptions:()=>wait.promise,onRecover:async()=>{calls++;return result();}},{factory:createGoogleRecoveryCard});
 const old=ui.button('Check saved Google Play subscription').props.onPress,work=old();
 ui.render({disabled:true});wait.resolve(enabled);await work;await old();assert.equal(calls,0);
 ui.render({disabled:false});await ui.button('Check saved Google Play subscription').props.onPress();assert.equal(calls,1);ui.unmount();
});
