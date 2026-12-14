import test from 'node:test';
import assert from 'node:assert/strict';
import {buildNativePackageUpdate, updateNativeDocumentPackageDraft} from '../src/api/custom-document-packages.mjs';
import {nativePackageRuntimeFixture} from './helpers/native-package-runtime-fixture.mjs';
import {owner, packageId, reference, details} from './helpers/package-create-recovery-fixture.mjs';
const input = () => ({packageId, expectedVersion: 1, clientInfo: {parties: [{name: ' New QA Buyer ', email: ' NEW@EXAMPLE.TEST '}], propertyAddress: ' New QA Road '}});
test('update DTO cannot create a package, change selection or accept caller authority/source/signing fields', () => {
  const body = buildNativePackageUpdate(input()); assert.equal(body.action, 'update_native_document_package_draft');
  assert.equal(body.nativeClientInfo.parties[0].name, ' New QA Buyer '); assert.equal(body.transaction, undefined);
  for (const patch of [{requestId: reference}, {transaction: 'seller'}, {documents: ['IABS']}, {version: 1}, {expectedVersion: true},
    {expectedVersion: 2147483647}, {packageId: 'bad'}, {clientInfo: {...input().clientInfo, profileDocuments: {}}},
    {clientInfo: {parties: [{name: 'QA', email: 'qa@example.test', role: 'broker'}]}}]) assert.throws(() => buildNativePackageUpdate({...input(), ...patch}));
});
test('update negotiates support, captures mutable input first, preserves ID and returns current server-normalized data', async () => {
  const f = nativePackageRuntimeFixture(); await f.session().save(details()); const source = input(); const original = f.apiOptions.fetchImpl;
  const saved = await updateNativeDocumentPackageDraft(f.client, owner, source, {...f.apiOptions, fetchImpl: (...args) => {
    source.expectedVersion = 900; source.clientInfo.parties[0].name = 'Changed'; return original(...args);
  }});
  assert.equal(saved.id, packageId); assert.equal(saved.requestId, reference); assert.equal(saved.version, 2);
  assert.equal(saved.clientInfo.parties[0].name, 'New QA Buyer'); assert.equal(saved.clientInfo.parties[0].email, 'new@example.test');
  assert.equal(f.requests.filter(row => row.action.startsWith('update_')).length, 1); assert.equal(f.rows.size, 1);
});
test('older or unsupported update capability receives no mutation', async () => {
  for (const version of [undefined, 0, 2, true]) {
    const f = nativePackageRuntimeFixture(), original = f.apiOptions.fetchImpl;
    await assert.rejects(updateNativeDocumentPackageDraft(f.client, owner, input(), {...f.apiOptions, fetchImpl: async (...args) => {
      const response = await original(...args); return Response.json({...await response.json(), nativePackageUpdateVersion: version});
    }}), {code: 'package_server_version'});
    assert.equal(f.requests.length, 1); assert.equal(f.rows.size, 0);
  }
});
test('lost update response has a distinct safe error and never repeats the update or creates another package', async () => {
  const f = nativePackageRuntimeFixture(); await f.session().save(details()); f.flags.lost = true;
  await assert.rejects(updateNativeDocumentPackageDraft(f.client, owner, input(), f.apiOptions), {code: 'package_update_unconfirmed'});
  assert.equal(f.requests.filter(row => row.action.startsWith('update_')).length, 1); assert.equal(f.rows.size, 1);
  assert.equal(f.rows.get(owner + ':' + reference).version, 2);
});
test('wrong account, package ID or persisted version cannot be reported as a successful edit', async () => {
  const f = nativePackageRuntimeFixture(); await f.session().save(details()); const original = f.apiOptions.fetchImpl;
  for (const change of [{id: reference}, {ownerUserId: reference}, {version: 1}]) {
    await assert.rejects(updateNativeDocumentPackageDraft(f.client, owner, input(), {...f.apiOptions, fetchImpl: async (...args) => {
      const body = JSON.parse(args[1].body), response = await original(...args), value = await response.json();
      if (body.action.startsWith('update_')) {value.package = {...value.package, ...change}; f.rows.get(owner + ':' + reference).version = 1;}
      return Response.json(value);
    }}), {code: 'package_update_unconfirmed'});
  }
  f.setAuthOwner(reference); const before = f.requests.length;
  await assert.rejects(updateNativeDocumentPackageDraft(f.client, owner, input(), f.apiOptions), {code: 'account_changed'}); assert.equal(f.requests.length, before);
});
