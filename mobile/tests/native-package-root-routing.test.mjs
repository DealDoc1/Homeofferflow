import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createAccountRequestGate} from '../src/data/account-request-gate.mjs';
const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const code = app.slice(app.indexOf('  const openGuidedForms = useCallback'), app.indexOf('  const openRepresentation =', app.indexOf('  const openGuidedForms = useCallback'))) + '\nopenGuidedForms;';
function fixture() {
  const gate = createAccountRequestGate(), owner = '11111111-1111-4111-8111-111111111111'; gate.setUser(owner);
  const calls = [], alerts = [], cleanup = {current: Promise.resolve(true)}, ref = {current: null};
  const context = {AppState: {currentState: 'active'}, useCallback: fn => fn, session: {user: {id: owner}}, requestGateRef: {current: gate}, nativeFlowRef: ref,
    nativeFlowOpenLockRef: {current: false}, nativeOfferCacheCleanupRef: cleanup, iabsPickerCacheCleanupRef: {current: Promise.resolve(true)}, nativePackageForms: {},
    nativePackages: {createFlow: options => {calls.push(options); return {...options, dispose() {}};}},
    setNativeFlow: value => {context.rendered = value;}, Alert: {alert: (...args) => alerts.push(args)}};
  return {context, gate, owner, calls, alerts, cleanup, ref, open: vm.runInNewContext(code, context)};
}

test('actual Guided Forms root callback opens native package flow under fixed account and no Linking or external workspace', async () => {
  const f = fixture(); assert.equal(await f.open(), true); assert.equal(f.ref.current.kind, 'packages'); assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].userId, f.owner); assert.equal(f.calls[0].formRuntime, f.context.nativePackageForms); assert.equal(f.calls[0].isCurrent(), true); assert.equal(f.calls[0].isVisible(), true); f.context.AppState.currentState = 'background'; assert.equal(f.calls[0].isVisible(), false);
  f.gate.setUser(null); f.gate.setUser(f.owner); assert.equal(f.calls[0].isCurrent(), false);
  assert.doesNotMatch(code, /Linking|openExternalWorkspace|openGuidedFormsInWebWorkspace/);
  assert.match(app, /<NativePackageHub key=.*flow=\{nativeFlow.flow\} onClose=\{\(\)=>closeNativeOffer\(nativeFlow\)\}/);
});

test('pending cache cleanup, competing flows and account changes cannot create duplicate or stale package routes', async () => {
  const f = fixture(); let release; f.cleanup.current = new Promise(resolve => {release = resolve;});
  const pending = f.open(); assert.equal(await f.open(), false); assert.equal(f.calls.length, 0); release(true); assert.equal(await pending, true);
  assert.equal(await f.open(), false); assert.equal(f.calls.length, 1);
  const g = fixture(); g.ref.current = {kind: 'listing'}; assert.equal(await g.open(), false); assert.equal(g.calls.length, 0);
  const h = fixture(); h.cleanup.current = new Promise(resolve => {release = resolve;}); const stale = h.open(); h.gate.setUser(null); h.gate.setUser(h.owner); release(true);
  assert.equal(await stale, false); assert.equal(h.calls.length, 0); assert.equal(h.alerts.length, 0);
});

test('failed private cleanup prevents entry, with a safe alert and unchanged saved work', async () => {
  const f = fixture(); f.cleanup.current = Promise.resolve(false); assert.equal(await f.open(), false); assert.equal(f.calls.length, 0);
  assert.equal(f.alerts.length, 1); assert.match(f.alerts[0][1], /saved packages are unchanged/); assert.doesNotMatch(f.alerts[0][1], /Private document/);
});

test('actual shared private-cache boundary awaits every cache, including invoice output, and fails closed', async () => {
  const code = app.slice(app.indexOf('const clearNativeDocumentCaches='), app.indexOf('const nativeSupport=')) + '\nclearNativeDocumentCaches;';
  const makeContext=(work={})=>({nativeOfferRuntime:{clearDocumentCaches:work.offers||asyncTrue},
    nativePackagePdfPreview:{clear:work.packages||asyncTrue},nativeContractPdf:{clear:work.contract||asyncTrue},
    nativeContractCalendar:{clear:work.calendar||asyncTrue},nativeBillingDocuments:{clearAll:work.invoice||asyncTrue}});
  const asyncTrue=async()=>true,calls=[];let releaseContract,releaseInvoice;
  const contract=new Promise(resolve=>{releaseContract=resolve;}),invoice=new Promise(resolve=>{releaseInvoice=resolve;});
  const clear=vm.runInNewContext(code,makeContext({offers:async()=>{calls.push('offers');return true;},packages:async()=>{calls.push('packages');return true;},
    contract:async()=>{calls.push('contract');await contract;return true;},calendar:async()=>{calls.push('calendar');return true;},invoice:async()=>{calls.push('invoice');await invoice;return true;}}));
  let done=false;const pending=clear().then(value=>{done=true;return value;});await Promise.resolve();
  assert.deepEqual(calls,['offers','packages','contract','calendar','invoice']);assert.equal(done,false);
  releaseContract();await Promise.resolve();assert.equal(done,false);releaseInvoice();assert.equal(await pending,true);
  for(const name of ['offers','packages','contract','calendar','invoice']){
    const failing=vm.runInNewContext(code,makeContext({[name]:async()=>false}));assert.equal(await failing(),false,name+' failure prevents reentry');
  }
});
