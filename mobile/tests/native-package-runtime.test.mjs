import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativePackageRuntime} from '../src/packages/native-package-runtime.mjs';
import {nativePackageRuntimeFixture} from './helpers/native-package-runtime-fixture.mjs';
import {details, owner, reference, packageId, key} from './helpers/package-create-recovery-fixture.mjs';
import React from 'react';
import {createNativePackageBindings} from '../src/packages/native-package-bindings.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../src/theme/homeofferflow-colors.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));

test('runtime uses device-only secure storage for UUIDs and actual typed API requests for one owned package', async () => {
  const f = nativePackageRuntimeFixture(), session = f.session();
  assert.deepEqual(await session.recover(), {kind: 'none'}); const saved = await session.save(details());
  assert.equal(saved.package.id, packageId); assert.equal(f.values.get(key), reference);
  assert.equal(f.requests.filter(row => row.action.startsWith('create_')).length, 1);
  for (const call of f.storageCalls) {
    assert.equal(call.options.keychainService, 'homeofferflow.package-create-requests');
    assert.equal(call.options.keychainAccessible, f.secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY);
  }
  assert.doesNotMatch(JSON.stringify(f.storageCalls), /QA Buyer|qa@example/);
});

test('fresh runtime/session recovers an interrupted saved response without another create or UUID', async () => {
  const f = nativePackageRuntimeFixture(); f.flags.lost = true; f.flags.failReadAfterWrite = true;
  await assert.rejects(f.session().save(details()), {code: 'package_save_unconfirmed'});
  f.flags.failReadAfterWrite = false;
  const restarted = f.createRuntime().createSession({userId: owner, isCurrent: () => f.flags.current});
  assert.equal((await restarted.recover()).package.id, packageId); assert.equal(f.ids(), 1);
  assert.equal(f.requests.filter(row => row.action.startsWith('create_')).length, 1);
});

test('the same SecureStore owner shares pending lanes even across separate runtime adapters', async () => {
  const f = nativePackageRuntimeFixture({timeoutMs: 10}); let release;
  f.flags.storeGate = new Promise(resolve => release = resolve);
  await assert.rejects(f.session().save(details()), {code: 'package_save_unconfirmed'});
  const other = f.createRuntime().createSession({userId: owner, isCurrent: () => true});
  await assert.rejects(other.recover(), {code: 'package_request_pending'});
  release(); await tick(); await tick();
  assert.deepEqual(await other.recover(), {kind: 'not_found', requestId: reference});
  assert.equal(f.requests.filter(row => row.action.startsWith('create_')).length, 0); assert.equal(f.ids(), 1);
});

test('disposed or account-changed sessions cannot access another account or start a package', async () => {
  const f = nativePackageRuntimeFixture(), old = f.session(); old.dispose();
  await assert.rejects(old.save(details()), {code: 'account_changed'}); assert.equal(f.requests.length, 0);
  const changed = f.session(); f.setAuthOwner('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
  await assert.rejects(changed.save(details()), {code: 'account_changed'});
  assert.equal(f.values.size, 0); assert.equal(f.ids(), 0);
});

test('acknowledged old flow stays closed while an explicit new session may start another package', async () => {
  const f = nativePackageRuntimeFixture(), session = f.session(); await session.save(details());
  await session.acknowledge({requestId: reference, packageId, expectedVersion: 1});
  await assert.rejects(session.save(details()), {code: 'package_already_saved'});
  const next = f.session(); const created = await next.save(details());
  assert.notEqual(created.requestId, reference); assert.equal(f.rows.size, 2); assert.equal(f.ids(), 2);
});

test('insecure/missing storage and invalid account adapters fail rather than falling back', () => {
  const f = nativePackageRuntimeFixture();
  assert.throws(() => createNativePackageRuntime({client: f.client, secureStore: {...f.secureStore, WHEN_UNLOCKED_THIS_DEVICE_ONLY: undefined}, uuid: {v4: () => reference}}));
  assert.throws(() => f.runtime.createSession({userId: owner}));
  assert.throws(() => f.runtime.createSession({userId: 'bad', isCurrent: () => true}));
});

test('concrete bindings share the existing address gateway and dispose its account scope with the package model', async () => {
  const f = nativePackageRuntimeFixture(), scopes = [], lookup = {};
  const bindings = createNativePackageBindings({React, colors, client: f.client, secureStore: f.secureStore,
    uuid: {v4: f.adapters.createRequestId}, apiOptions: f.apiOptions, Alert: {alert() {}},
    addressRuntime: {createAddressLookup: scope => {scopes.push(scope); return lookup;}},
    ...Object.fromEntries(['SafeAreaView', 'ScrollView', 'View', 'Text', 'TextInput', 'Pressable', 'ActivityIndicator'].map(name => [name, name]))});
  const model = bindings.createDetails({userId: owner, selection: details(), isCurrent: () => f.flags.current});
  assert.equal(typeof bindings.DetailsScreen, 'function'); assert.equal(model.addressLookup(), lookup); assert.equal(model.addressLookup(), lookup);
  assert.equal(typeof bindings.PreparationScreen, 'function');
  assert.equal(scopes.length, 1); assert.equal(scopes[0].userId, owner); assert.equal(scopes[0].isCurrent(), true);
  await model.load(); model.dispose(); assert.equal(scopes[0].isCurrent(), false); assert.equal(model.addressLookup(), undefined);
  assert.equal(f.ids(), 0); assert.equal(f.requests.some(row => row.action.startsWith('create_')), false);
});
