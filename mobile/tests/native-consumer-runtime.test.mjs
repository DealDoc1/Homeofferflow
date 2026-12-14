import test from 'node:test';
import assert from 'node:assert/strict';
import {consumerFormFixture, owner, requestId} from './helpers/consumer-form-fixture.mjs';
const creates = f => f.requests.filter(row => row.body?.action.startsWith('create_')).length;
test('both actual consumer SDK save paths require source/recovery first, write once and persist only device-only UUIDs', async () => {
  for (const code of ['TXR-1506', 'TXR-1508']) {
    const f = consumerFormFixture(), s = f.session(); await s.loadSources(); assert.throws(() => s.createInterview(code)); await s.recover(code);
    const model = s.createInterview(code); assert.equal(model.getValues()[code === 'TXR-1506' ? 'noticeAcknowledgment' : 'unrepresentedAcknowledgment'], false);
    const m = await f.interview(s, code), saved = await s.save(m.collect()); assert.equal(saved.agreement.formCode, code); assert.equal(f.rows.size, 1);
    await assert.rejects(s.save(m.collect())); assert.equal(creates(f), 1); assert.deepEqual([...f.values.values()], [requestId]);
    assert.ok(f.storageCalls.every(row => row.options.keychainService === 'homeofferflow.consumer-create-requests' && row.options.keychainAccessible === 'device-only'));
    assert.doesNotMatch(JSON.stringify(f.storageCalls), /José|Fictional QA/); assert.equal(s.createDeliveryReview, undefined); assert.equal(s.acknowledge, undefined); s.dispose(); assert.equal(f.values.size, 1);
  }
});
test('lost reply and remount recover the actual saved record without replacement or another UUID', async () => {
  const f = consumerFormFixture(), s = f.session(), m = await f.interview(s); f.flags.lost = true;
  await assert.rejects(s.save(m.collect())); s.dispose(); const next = f.session(), recovered = await next.recover('TXR-1506');
  assert.equal(recovered.kind, 'saved_agreement'); assert.equal(recovered.agreement.clientNames[0], 'QA José 李'); assert.equal(f.rows.size, 1); assert.equal(creates(f), 1); assert.equal(f.ids(), 1);
  assert.throws(() => next.createInterview('TXR-1506')); assert.equal(f.values.size, 1);
});
test('unknown lookup cannot look absent; signed and reserved records remain existing delivery recoveries', async () => {
  const f = consumerFormFixture(), s = f.session(), m = await f.interview(s); const result = await s.save(m.collect());
  f.flags.failRead = true; await assert.rejects(f.session().recover('TXR-1506')); assert.equal(creates(f), 1); f.flags.failRead = false;
  f.rows.get(result.agreement.id).deliveryReserved = true; assert.equal((await f.session().recover('TXR-1506')).kind, 'saved_delivery');
  assert.equal((await f.session().openSavedAgreement(result.agreement.id)).requestId, null); assert.equal(creates(f), 1);
});
test('source changes before write keep the original request and never POST to an unsupported source/server', async () => {
  const f = consumerFormFixture(), s = f.session(), m = await f.interview(s); f.sources[0].source_revision = 'changed';
  await assert.rejects(s.save(m.collect()), {code: 'standalone_source_changed'}); assert.equal(creates(f), 0); assert.equal(f.values.size, 1);
  const g = consumerFormFixture(); g.flags.version = 0; await assert.rejects(g.session().loadSources(), {code: 'standalone_server_version'}); assert.equal(g.values.size, 0);
});
test('separate runtime wrappers share SecureStore pending lanes and late writes cannot start an old timed-out operation', async () => {
  const f = consumerFormFixture(), runtime = f.createRuntime({timeoutMs: 10}), s = runtime.createSession({userId: owner, isCurrent: () => true});
  const m = await f.interview(s); let release; f.flags.storeGate = new Promise(resolve => release = resolve);
  await assert.rejects(s.save(m.collect()), {code: 'standalone_unconfirmed'});
  await assert.rejects(f.session().recover('TXR-1506'), {code: 'standalone_pending'}); release();
  for (let i = 0; i < 3; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal((await f.session().recover('TXR-1506')).kind, 'not_found'); assert.equal(f.ids(), 1); assert.equal(creates(f), 0);
});
test('fixed account and address context are guarded on auth changes and disposal', async () => {
  const f = consumerFormFixture(), s = f.session(), m = await f.interview(s); const lookup = s.createAddressLookup(); assert.equal(lookup.isCurrent(), true);
  f.setOwner('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); await assert.rejects(s.save(m.collect()), {code: 'account_changed'}); assert.equal(creates(f), 0);
  s.dispose(); assert.equal(lookup.isCurrent(), false); assert.throws(() => m.getValues());
});
test('one account can prepare both forms with distinct device references and document identities',async()=>{
  const f=consumerFormFixture(),saved=[];
  for(const code of ['TXR-1506','TXR-1508']){const s=f.session(),m=await f.interview(s,code);saved.push((await s.save(m.collect())).agreement);s.dispose();}
  assert.notEqual(saved[0].id,saved[1].id);assert.equal(f.rows.size,2);assert.equal(f.values.size,2);assert.equal(f.ids(),2);
});
