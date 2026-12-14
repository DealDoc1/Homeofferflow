import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createConsumerInterviewModel} from '../src/consumer/consumer-interview-model.mjs';
import {WEB_CONSUMER_FORMS} from '../src/consumer/web-consumer-questions.generated.mjs';
import {owner, consumerValues} from './helpers/consumer-form-fixture.mjs';
test('canonical consumer metadata/conditional generator is synchronized with both website dialogs', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  execFileSync(process.env.HOF_PYTHON || 'python3', ['scripts/build_native_consumer_questions.py', '--check'], {cwd: root, env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}});
  for (const form of Object.values(WEB_CONSUMER_FORMS)) assert.match(form.sourceSha256, /^[0-9a-f]{64}$/);
});
test('both TurboTax-style interviews expose every canonical question and start with acknowledgements unchecked', () => {
  for (const code of ['TXR-1506', 'TXR-1508']) {
    const m = createConsumerInterviewModel({userId: owner, formCode: code});
    const values = m.getValues(); assert.equal(values[code === 'TXR-1506' ? 'noticeAcknowledgment' : 'unrepresentedAcknowledgment'], false);
    assert.deepEqual(Object.keys(values).sort(), WEB_CONSUMER_FORMS[code].fields.map(row => row.name).sort());
    assert.ok(m.validateAll()); assert.throws(() => m.collect());
    for (const [name, value] of Object.entries(consumerValues[code])) m.set(name, value);
    assert.equal(m.validateAll(), null); assert.equal(m.collect().clientNames[0], 'QA José 李');
    assert.equal(new Set(m.getSteps().flatMap(step => step.fields.map(field => field.name))).size, m.getFields().length);
  }
});
test('exact copied website condition requires second customer status then clears it when that customer is removed', () => {
  const m = createConsumerInterviewModel({userId: owner, formCode: 'TXR-1508', initialValues: consumerValues['TXR-1508']});
  assert.equal(m.getFields().some(row => row.name === 'otherBroker2'), false); m.set('customerTwo', 'Second QA');
  assert.equal(m.getFields().find(row => row.name === 'otherBroker2').required, true); assert.match(m.validate('showing').otherBroker2, /Complete/);
  m.set('otherBroker2', 'yes'); assert.deepEqual(m.collect().otherBrokerAgreement, ['no', 'yes']);
  m.set('customerTwo', '  '); assert.equal(m.getValues().otherBroker2, ''); assert.deepEqual(m.collect().otherBrokerAgreement, ['no']);
});
test('Unicode names and full address are retained, oversized text and unknown options cannot collect, and acknowledgement is never coerced', () => {
  const m = createConsumerInterviewModel({userId: owner, formCode: 'TXR-1506', initialValues: consumerValues['TXR-1506']});
  m.set('consumerOne', '李'.repeat(180)); assert.equal(m.collect().clientNames[0].length, 180); m.set('consumerOne', '李'.repeat(181)); assert.ok(m.validateAll());
  assert.throws(() => m.set('noticeAcknowledgment', 'true')); m.set('consumerOne', 'QA'); m.set('consumerRole', 'unknown'); assert.ok(m.validate('clients').consumerRole);
  const s = createConsumerInterviewModel({userId: owner, formCode: 'TXR-1508', initialValues: consumerValues['TXR-1508']});
  const address = {formattedAddress: '2 QA Road, Plano, TX 75024', components: []}; s.setAddressSelection(address); assert.equal(s.collect().propertyAddress, address.formattedAddress);
  for (const value of [{}, {...address, formattedAddress: 'a'.repeat(401)}]) assert.throws(() => s.setAddressSelection(value));
  assert.equal(s.collect().propertyAddress, address.formattedAddress);
});
test('typed initial answers, dirty state and disposal retain no private answer after closing', () => {
  assert.throws(() => createConsumerInterviewModel({userId: owner, formCode: 'TXR-1506', initialValues: {owner: 'PRIVATE'}}));
  assert.throws(() => createConsumerInterviewModel({userId: owner, formCode: 'TXR-1506', initialValues: {noticeAcknowledgment: 'true'}}));
  const m = createConsumerInterviewModel({userId: owner, formCode: 'TXR-1506'}); assert.equal(m.isDirty(), false); m.set('consumerOne', 'QA'); assert.equal(m.isDirty(), true);
  m.dispose(); assert.throws(() => m.getValues()); assert.throws(() => m.set('consumerOne', 'Other QA'));
});
