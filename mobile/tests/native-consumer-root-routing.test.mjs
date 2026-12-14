import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createAccountRequestGate} from '../src/data/account-request-gate.mjs';
import {consumerFormFixture,owner} from './helpers/consumer-form-fixture.mjs';
const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
const source=app.slice(app.indexOf('  const openNativeConsumer=useCallback'),app.indexOf('  const openNativeDisclosures='))+'\nopenNativeConsumer;';
function fixture(){const f=consumerFormFixture(),gate=createAccountRequestGate();gate.setUser(owner);const flowRef={current:null},lock={current:false},cleanup={current:Promise.resolve(true)},sessions=[],alerts=[];
 const context={useCallback:fn=>fn,session:{user:{id:owner}},requestGateRef:{current:gate},nativeFlowRef:flowRef,nativeFlowOpenLockRef:lock,nativeOfferCacheCleanupRef:cleanup,iabsPickerCacheCleanupRef:{current:Promise.resolve(true)},nativeConsumerRuntime:{createSession:options=>{const flow=f.runtime.createSession(options);sessions.push(flow);return flow;}},setNativeFlow:()=>{},Alert:{alert:(...args)=>alerts.push(args)}};
 return {...f,open:vm.runInNewContext(source,context),gate,flowRef,lock,cleanup,sessions,alerts};}
test('actual saved-consumer entry is native and fixed to the account epoch without creating anything',async()=>{
 const f=fixture(),id='22222222-2222-4222-8222-222222222222';assert.equal(await f.open(id),true);assert.equal(f.flowRef.current.kind,'consumer');assert.equal(f.flowRef.current.initialAgreementId,id);assert.equal(f.sessions.length,1);assert.equal(f.requests.length,0);assert.equal(f.ids(),0);f.gate.setUser(null);f.gate.setUser(owner);assert.equal(f.sessions[0].isCurrent(),false);
});
test('shared entry lock, failed cache cleanup and changed account prevent consumer navigation',async()=>{
 const f=fixture();let release;f.cleanup.current=new Promise(r=>release=r);const first=f.open();assert.equal(await f.open(),false);release(true);assert.equal(await first,true);assert.equal(f.sessions.length,1);
 for(const failure of ['cleanup','account']){const g=fixture();if(failure==='cleanup')g.cleanup.current=Promise.resolve(false);else g.gate.setUser(null);assert.equal(await g.open(),false);assert.equal(g.sessions.length,0);assert.equal(g.requests.length,0);}
});
