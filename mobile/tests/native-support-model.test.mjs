import test from'node:test';
import assert from'node:assert/strict';
import{readFileSync}from'node:fs';
import{spawnSync}from'node:child_process';
import vm from'node:vm';
import{supportFixture,supportKey,owner,requestId}from'./helpers/native-support-fixture.mjs';
import{emptySupportForm,supportFormErrors,supportFormPayload}from'../src/support/support-form.mjs';
const sends=f=>f.requests.filter(r=>r.body.action==='submit_native_feedback');
const tick=()=>new Promise(r=>setImmediate(r));
test('canonical support schema and native structured message match the actual website formatter',()=>{
 const root=new URL('../../',import.meta.url),check=spawnSync('python3',['scripts/build_native_support_fields.py','--check'],{cwd:root,encoding:'utf8'});assert.equal(check.status,0,check.stderr);
 const source=readFileSync(new URL('../../index.html',import.meta.url),'utf8'),start=source.indexOf('    const submittedMessage = issueType'),end=source.indexOf('    const feedbackRole =',start),code=source.slice(start,end)+'\nsubmittedMessage;';
 for(const issueType of ['bug','missing_addendum','ai_review']){
  const form={...emptySupportForm(),issueType,message:'Fictional note',transaction:'Purchase',formName:'TXR-1919',scenario:'AI-CAL-01',anonymized:true,useful:'Useful point',concern:'None',missing:'None',disclaimer:'yes',overclaiming:'no',disposition:'keep'};
  const expected=vm.runInNewContext(code,{issueType,message:form.message,missingFormName:form.formName,missingFormTransaction:form.transaction,aiReviewFields:form});assert.equal(supportFormPayload(form).message,expected);assert.deepEqual(supportFormErrors(form),{});
 }
 const form={...emptySupportForm(),issueType:'ai_review',message:'Fictional'};assert.equal(Object.keys(supportFormErrors(form)).length,8);assert.ok(supportFormErrors({...emptySupportForm(),message:'字'.repeat(4000)}).message);
});
test('loading reads catalog only; ordinary submit persists one UUID before POST, returns receipt and clears text/reference',async()=>{
 const f=supportFixture(),m=f.session();await m.load();assert.equal(m.getSnapshot().phase,'editing');assert.equal(m.getSnapshot().isDirty,false);assert.equal(f.values.size,0);assert.equal(f.ids(),0);m.change('message','Fictional support note');assert.equal(await m.submit(),true);const state=m.getSnapshot();assert.equal(state.phase,'confirmed');assert.equal(state.recoveryCleared,true);assert.equal(state.form.message,'');assert.equal(sends(f).length,1);assert.equal(f.ids(),1);assert.equal(f.values.size,0);assert.ok(f.storageCalls.every(c=>c.options.keychainService==='homeofferflow.support-requests'&&c.options.keychainAccessible==='device-only'));assert.ok(f.storageCalls.filter(c=>c.method==='set').every(c=>/^[0-9a-f-]{36}$/.test(c.value)));
 assert.equal(m.startAnother(),true);assert.equal(f.ids(),1);assert.equal(sends(f).length,1);
});
test('lost response is recovered after session replacement with no duplicate, no persisted message and no new UUID',async()=>{
 const f=supportFixture(),m=f.session();await m.load();m.change('message','Fictional private note');f.flags.lost=true;assert.equal(await m.submit(),false);assert.equal(m.getSnapshot().phase,'uncertain');assert.equal(f.values.get(supportKey),requestId);m.dispose();const next=f.session();await next.load();assert.equal(next.getSnapshot().phase,'confirmed');assert.equal(next.getSnapshot().recovered,true);assert.equal(next.getSnapshot().form.message,'');assert.equal(f.values.size,0);assert.equal(sends(f).length,1);assert.equal(f.ids(),1);assert.doesNotMatch(JSON.stringify(f.storageCalls.filter(c=>c.method==='set')),/private note/);
});
test('absent receipt permits explicit retry using the same retained reference',async()=>{
 const f=supportFixture(),m=f.session();await m.load();m.change('message','Fictional');f.flags.noInsert=true;await m.submit();assert.equal(m.getSnapshot().phase,'uncertain');await m.check();assert.equal(m.getSnapshot().phase,'editing');f.flags.noInsert=false;await m.submit();assert.equal(sends(f).length,2);assert.ok(sends(f).every(r=>r.body.requestId===requestId));assert.equal(f.records.size,1);assert.equal(f.ids(),1);
});
test('duplicate submit and edits during request work are blocked and the reviewed message is stable',async()=>{
 const f=supportFixture(),m=f.session();await m.load();m.change('message','Reviewed note');let release;f.flags.sendGate=new Promise(r=>release=r);const first=m.submit();assert.equal(await m.submit(),false);assert.equal(m.change('message','Unreviewed'),false);const snapshot=m.getSnapshot();snapshot.form.message='Caller mutation';await tick();release();assert.equal(await first,true);assert.equal(sends(f).length,1);assert.equal(sends(f)[0].body.nativeMessage,'Reviewed note');
});
test('reference cleanup failure preserves confirmed status and prevents a new reference until checked',async()=>{
 const f=supportFixture(),m=f.session();await m.load();m.change('message','Fictional');f.flags.deleteFail=true;await m.submit();assert.equal(m.getSnapshot().phase,'confirmed');assert.equal(m.getSnapshot().canStartAnother,false);assert.equal(m.startAnother(),false);assert.equal(f.values.get(supportKey),requestId);f.flags.deleteFail=false;await m.check();assert.equal(m.getSnapshot().canStartAnother,true);assert.equal(f.values.size,0);assert.equal(sends(f).length,1);
});
test('new account lifetime suppresses late storage work and the next session recovers the original nonce',async()=>{
 const f=supportFixture(),m=f.session();await m.load();m.change('message','Abandoned note');let release;f.flags.storageGate=new Promise(r=>release=r);const work=m.submit();await tick();const next=f.session();assert.equal(m.isCurrent(),false);release();await work;await next.load();assert.equal(m.getSnapshot().form,null);assert.equal(sends(f).length,0);assert.equal(next.getSnapshot().hasPendingRequest,true);next.change('message','New reviewed note');await next.submit();assert.equal(f.ids(),1);assert.equal(sends(f).length,1);
});
test('timed-out noncancellable storage keeps the shared lane closed until work settles',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const f=supportFixture({timeoutMs:5}),m=f.session();await m.load();m.change('message','Fictional');let release;f.flags.storageGate=new Promise(r=>release=r);const work=m.submit();await tick();t.mock.timers.tick(5);await work;const next=f.session();await next.load();assert.equal(next.getSnapshot().phase,'error');assert.equal(sends(f).length,0);release();await tick();await next.load();assert.equal(next.getSnapshot().hasPendingRequest,true);assert.equal(f.ids(),1);
});
test('old server, invalid stored references and required calibration fields cannot submit',async()=>{
 const old=supportFixture();old.flags.version=undefined;const a=old.session();await a.load();assert.equal(a.getSnapshot().phase,'error');assert.equal(await a.submit(),false);assert.equal(old.ids(),0);
 const f=supportFixture();f.values.set(supportKey,'invalid');const m=f.session();await m.load();assert.equal(m.getSnapshot().phase,'error');assert.equal(await m.submit(),false);assert.equal(sends(f).length,0);
 const good=supportFixture(),b=good.session();await b.load();b.change('issueType','ai_review');b.change('message','Fictional');assert.equal(await b.submit(),false);assert.equal(good.ids(),0);assert.ok(b.getSnapshot().errors.anonymized);
});
