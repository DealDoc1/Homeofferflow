import test from 'node:test';
import assert from 'node:assert/strict';
import {packageFormFixture, interviewValues, owner} from './helpers/package-form-fixture.mjs';
import {listingValues} from './helpers/listing-save-fixture.mjs';
import {createRepresentationInterviewModel} from '../src/representation/representation-interview-model.mjs';
import {packetOptions} from './helpers/representation-fixtures.mjs';

test('actual native representation session opens only selected source and prefills complete names without terms or send authority', async () => {
  const f = packageFormFixture(); f.saved.clientInfo.parties.push({name: 'Second QA 李', email: 'second@example.test', role: 'buyer'});
  const child = await f.open(), s = child.session; assert.equal(child.kind, 'representation');
  assert.equal((await s.loadSources()).length, 1); await s.recover(child.formCode); const m = s.createInterview(child.formCode);
  assert.equal(m.getValues().clientOne, 'QA Client 李'); assert.equal(m.getValues().clientTwo, 'Second QA 李');
  assert.equal(m.getValues().termStart, ''); assert.equal(m.getValues().purchasePercentage, '');
  assert.equal(s.createInterview(child.formCode), m); assert.throws(() => s.createInterview('TXR-1501'));
  for (const key of ['send', 'createDeliveryReview', 'createDocumentReview', 'acknowledge', 'openEditAgreement']) assert.equal(s[key], undefined);
  assert.equal(f.rep.records.size, 0); child.dispose(); assert.throws(() => m.getValues());
});

test('long representation and notice choices preserve exact client context without checking acknowledgements', async () => {
  let active = true;
  const base = {userId: owner, isCurrent: () => active, loadSources: async () => [{id: 'local', formCode: 'TXR-1501'}],
    createInterview: () => createRepresentationInterviewModel({formCode: 'TXR-1501', userId: owner, packetOptions: packetOptions()}),
    getSource: () => ({id: 'local', formCode: 'TXR-1501'}), dispose: () => active = false};
  const f = packageFormFixture('TXR-1501', {representationRuntime: {createSession: () => base}}); f.saved.documents.push('TXR-1506');
  const child = await f.open(); await child.session.loadSources(); const m = child.session.createInterview('TXR-1501');
  const v = m.getValues(); assert.equal(v.clientEmail, 'qa@example.test'); assert.equal(v.includeInformationNotice, true);
  assert.equal(v.noticeConsumerRole, 'buyer'); assert.equal(v.noticeAcknowledgment, false); assert.equal(v.includeAgentIabs, false);
  assert.equal(v.termEnd, ''); assert.equal(v.retainerAmount, ''); child.dispose();
});

test('actual sale and lease listing sessions prefill clients/address, save once and keep recovery references', async () => {
  for (const code of ['TXR-1101', 'TXR-1102']) {
    const f = packageFormFixture(code), child = await f.open(), s = child.session; await s.loadSources(); await s.recover(code);
    const m = s.createInterview(code), prefix = code === 'TXR-1101' ? 'seller' : 'landlord';
    assert.equal(m.getValues()[prefix + '_one'], 'QA Client 李'); assert.equal(m.getValues().property_address, '2 Fictional QA Road');
    assert.equal(m.getValues().client_email,'qa@example.test'); assert.equal(m.getValues().client_email_2,'');
    assert.equal(m.getValues().term_start, '');
    for (const [key, value] of Object.entries(listingValues[code])) if (![prefix + '_one', 'property_address'].includes(key)) m.set(key, value);
    const result = await s.save(m.collect()); assert.equal(result.agreement.clientNames[0], 'QA Client 李'); assert.equal(child.accepts(result), true);
    assert.equal(f.listing.rows.size, 1); assert.equal(f.listing.values.size, 1); child.dispose(); assert.equal(f.listing.values.size, 1);
    assert.equal(f.listing.requests.filter(row => row.body && /send|signing/.test(row.body.action)).length, 0);
  }
});

test('actual representation save rechecks owned package and returns the existing native save protocol without sending', async () => {
  const f = packageFormFixture(), child = await f.open(), s = child.session; await s.loadSources(); await s.recover('TXR-1507');
  const m = s.createInterview('TXR-1507'); for (const [key, value] of Object.entries(interviewValues)) if (!['clientOne', 'clientTwo'].includes(key) && Object.hasOwn(m.getValues(), key)) m.set(key, value);
  const result = await s.save(m.collect()); assert.equal(child.accepts(result), true); assert.equal(f.calls.filter(row => row.kind === 'plan').length, 2);
  assert.equal(f.rep.records.size, 1); child.dispose(); assert.equal(f.rep.values.size, 1);
  assert.equal(f.rep.events.filter(row => row.body && /send|signing/.test(row.body.action)).length, 0);
});

test('changed package, unavailable preparation, authority tampering and unsupported documents cannot open/write a form', async () => {
  const f = packageFormFixture(); const prior = structuredClone(f.saved); f.saved.version = 2;
  await assert.rejects(f.open({package: prior})); f.saved.version = 1; f.flags.canPrepare = false; await assert.rejects(f.open());
  f.flags.canPrepare = true; await assert.rejects(f.open({userId: f.saved.id}));
  for (const code of ['TXR-1506', 'IABS', 'TREC-55-1', 'not-a-form']) {assert.equal(f.runtime.supports(code), false); await assert.rejects(f.open({documentCode: code}));}
  assert.equal(f.rep.events.length, 0); assert.equal(f.listing.rows.size, 0);
});

test('package/client changes before explicit save stop creation; stale contexts expose no saved receipt', async () => {
  const f = packageFormFixture(), child = await f.open(), s = child.session; await s.loadSources(); await s.recover('TXR-1507');
  const m = s.createInterview('TXR-1507'); for (const [key, value] of Object.entries(interviewValues)) if (Object.hasOwn(m.getValues(), key)) m.set(key, value);
  const answers = m.collect(); await assert.rejects(s.save({...answers, clientNames: ['Wrong QA']})); f.saved.version = 2;
  await assert.rejects(s.save(answers)); assert.equal(f.rep.records.size, 0); f.flags.current = false;
  assert.equal(child.accepts({kind: 'saved_agreement', agreement: {userId: owner, id: f.saved.id, formCode: 'TXR-1507'}}), false);
  await assert.rejects(s.recover('TXR-1507')); child.dispose(); child.dispose();
});

test('prefill uses actual owned data and a same-version content change still blocks saving unseen package details',async()=>{
  const f=packageFormFixture(),tampered=structuredClone(f.saved);tampered.clientInfo.parties[0].name='Untrusted replacement';
  const child=await f.open({package:tampered}),s=child.session;await s.loadSources();await s.recover('TXR-1507');
  const m=s.createInterview('TXR-1507');assert.equal(m.getValues().clientOne,'QA Client 李');
  for(const [key,value] of Object.entries(interviewValues))if(Object.hasOwn(m.getValues(),key))m.set(key,value);
  f.saved.clientInfo.parties[0].email='changed@example.test';await assert.rejects(s.save(m.collect()));assert.equal(f.rep.records.size,0);child.dispose();
});
