import test from 'node:test';
import assert from 'node:assert/strict';
import {listingSaveFixture,owner,sourceId,requestId,listingValues} from './helpers/listing-save-fixture.mjs';
import {listingInterviewHost as render} from './helpers/listing-interview-host.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
test('runtime owns catalog/source/model and requires recovery before a new interview',async()=>{
 const f=listingSaveFixture(),s=f.session();assert.equal(f.requests.length,0);assert.throws(()=>s.createInterview('TXR-1101'),/available/);const sources=await s.loadSources();sources[0].id='wrong';assert.throws(()=>s.createInterview('TXR-1101'),/last save/);assert.equal((await s.recover('TXR-1101')).kind,'none');const model=s.createInterview('TXR-1101');assert.equal(s.getSource().id,sourceId);assert.equal(model.userId,owner);assert.equal(s.createInterview('TXR-1101'),model);assert.equal(f.requests.filter(r=>r.init.method==='POST').length,0);assert.equal(s.createAddressLookup().isCurrent(),true);s.dispose();assert.throws(()=>model.getValues(),/closed/);
});
test('both forms persist only a device-local UUID before POST and keep it after save, recovery and disposal',async()=>{
 for(const code of ['TXR-1101','TXR-1102']){const f=listingSaveFixture(),s=f.session(),model=await f.interview(s,code);const saved=await s.save(model.collect());assert.equal(saved.agreement.formCode,code);assert.deepEqual([...f.values.values()],[requestId]);assert.doesNotMatch(JSON.stringify([...f.values]),/QA Landlord|José|property_address|compensation/);assert.ok(f.storageCalls.every(c=>c.options.keychainAccessible==='device-only'&&c.options.keychainService===(c.key.startsWith('hof.listing-delivery.')?'homeofferflow.listing-delivery-requests':'homeofferflow.listing-create-requests')));assert.equal(f.storageCalls.some(c=>c.method==='remove'),false);s.dispose();const restored=f.session(),result=await restored.recover(code);assert.equal(result.kind,'saved_agreement');assert.equal(result.agreement.id,saved.agreement.id);assert.equal(f.requests.filter(r=>r.init.method==='POST').length,1);assert.equal(f.values.size,1);assert.equal(restored.acknowledge,undefined);}
});
test('lost response reopens the same agreement, does not resend and cannot start another draft',async()=>{
 const f=listingSaveFixture(),s=f.session(),model=await f.interview(s);f.flags.lost=true;await assert.rejects(s.save(model.collect()),{code:'listing_unconfirmed'});s.dispose();const next=f.session();await next.loadSources();const recovered=await next.recover('TXR-1101');assert.equal(recovered.kind,'saved_agreement');assert.equal(f.rows.size,1);assert.equal(f.requests.filter(r=>r.init.method==='POST').length,1);assert.throws(()=>next.createInterview('TXR-1101'));assert.equal(f.ids(),1);
});
test('unknown missing read protocols do not clear the original reference',async()=>{
 const f=listingSaveFixture(),s=f.session(),model=await f.interview(s);f.flags.version=undefined;await assert.rejects(s.save(model.collect()),{code:'listing_server_version'});assert.equal(f.values.size,1);f.flags.missingProtocol=true;await assert.rejects(f.session().recover('TXR-1101'),{code:'listing_unconfirmed'});assert.equal(f.values.size,1);assert.equal(f.ids(),1);
});
test('storage failure and timed-out noncancellable storage keep the lane closed across session replacement',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const f=listingSaveFixture({recoveryTimeoutMs:5}),s=f.session(),model=await f.interview(s);const gate=deferred(),write=f.secureStore.setItemAsync;f.secureStore.setItemAsync=async(...args)=>{await gate.promise;return write(...args);};const work=s.save(model.collect()),rejected=assert.rejects(work,{code:'listing_unconfirmed'});await tick();t.mock.timers.tick(5);await rejected;s.dispose();const next=f.session();await assert.rejects(next.recover('TXR-1101'),{code:'listing_pending'});gate.resolve();await tick();assert.equal((await next.recover('TXR-1101')).kind,'not_found');assert.equal(f.requests.filter(r=>r.init.method==='POST').length,0);assert.equal(f.values.size,1);
 const g=listingSaveFixture(),session=g.session(),m=await g.interview(session);g.secureStore.setItemAsync=async()=>{throw Error('fixture denied');};await assert.rejects(session.save(m.collect()),{code:'listing_storage'});assert.equal(g.requests.filter(r=>r.init.method==='POST').length,0);
});
test('sign-out/relogin during a storage write prevents any late account save',async()=>{
 const f=listingSaveFixture();let current=true;const s=f.session({isCurrent:()=>current}),model=await f.interview(s),gate=deferred(),write=f.secureStore.setItemAsync;f.secureStore.setItemAsync=async(...args)=>{await gate.promise;return write(...args);};const work=s.save(model.collect());await tick();current=false;gate.resolve();await assert.rejects(work,{code:'account_changed'});assert.equal(f.requests.filter(r=>r.init.method==='POST').length,0);assert.equal(f.values.size,1);
});
test('server rollback, source revision changes and known validation never replace the request UUID',async()=>{
 const f=listingSaveFixture(),s=f.session(),m=await f.interview(s);f.sources[0].source_revision='changed';await assert.rejects(s.save(m.collect()),{code:'listing_source_unavailable'});assert.equal(f.requests.filter(r=>r.init.method==='POST').length,0);assert.equal(f.ids(),1);f.sources[0].source_revision='source-v1';f.flags.postError='Review the listing terms.';await assert.rejects(s.save(m.collect()),{code:'listing_validation'});assert.equal((await s.recover('TXR-1101')).kind,'not_found');f.flags.postError=null;const result=await s.save(m.collect());assert.equal(result.requestId,requestId);assert.equal(f.ids(),1);assert.equal(f.rows.size,1);
});
test('actual native screen prepares through the runtime and shows only the confirmed owned receipt',async()=>{
 const f=listingSaveFixture(),s=f.session(),model=await f.interview(s),source=s.getSource();const ui=render({model,userId:owner,sourceId:source.id,sourceRevision:source.revision,isCurrent:s.isCurrent,onPrepare:answers=>s.save(answers),onRecover:()=>s.recover(model.formCode),onClose:()=>s.dispose(),addressLookup:s.createAddressLookup()});for(let i=0;i<5;i++){ui.button('Continue').props.onPress();ui.render();}assert.equal(f.rows.size,0);await ui.button('Prepare agreement').props.onPress();ui.render();assert.match(ui.text,/listing agreement is saved/);assert.equal(f.rows.size,1);assert.equal(f.values.size,1);assert.equal(f.storageCalls.some(c=>c.method==='remove'),false);
});
test('save snapshots reviewed terms before awaiting the pending delivery reference',async()=>{
 const f=listingSaveFixture(),s=f.session(),model=await f.interview(s),answers=model.collect(),gate=deferred(),read=f.secureStore.getItemAsync;
 f.secureStore.getItemAsync=async(key,...args)=>{if(key.startsWith('hof.listing-delivery.'))await gate.promise;return read(key,...args);};
 const work=s.save(answers);await tick();answers.clientNames[0]='Changed after Prepare';answers.agreementData.listing_price='999999';gate.resolve();const result=await work;assert.equal(result.agreement.clientNames[0],'José QA 李');assert.notEqual(result.agreement.answers.listing_price,'999999');
});
