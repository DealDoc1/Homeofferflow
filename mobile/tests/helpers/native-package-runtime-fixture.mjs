import {createNativePackageRuntime} from '../../src/packages/native-package-runtime.mjs';
import {packageRecoveryFixture, capabilities, owner, packageRow, packageId} from './package-create-recovery-fixture.mjs';
import {packageServer} from './document-package-library-fixture.mjs';
export function nativePackageRuntimeFixture({timeoutMs = 30000} = {}) {
  const f = packageRecoveryFixture({timeoutMs}), storageCalls = [], requests = []; let authOwner = owner;
  const secureStore = {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
    getItemAsync: async (key, options) => {storageCalls.push({kind: 'get', key, options}); return f.storage.getItem(key);},
    setItemAsync: async (key, value, options) => {storageCalls.push({kind: 'set', key, value, options}); return f.storage.setItem(key, value);},
    deleteItemAsync: async (key, options) => {storageCalls.push({kind: 'remove', key, options}); return f.storage.removeItem(key);}};
  const client = {auth: {getSession: async () => ({data: {session: {user: {id: authOwner}, access_token: 'fictional-' + authOwner}}})}};
  const apiOptions = {fetchImpl: async (url, init) => {
    if (url !== 'https://www.homeofferflow.com/api/admin-dashboard') throw Error('Unexpected origin');
    const body = JSON.parse(init.body), userId = init.headers.Authorization.slice('Bearer fictional-'.length); requests.push(body);
    if (body.action === 'native_document_package_capabilities') return Response.json({ok: true, ...capabilities, nativePackageDraftVersion: f.flags.capable ? 1 : 0});
    if (body.action === 'validate_agent_document_package_draft') {const result = packageServer(body); return Response.json(result.value, {status: result.status});}
    if (body.action === 'create_native_document_package_draft') {
      if (f.values.get('hof.package-create.' + userId) !== body.requestId) throw Error('UUID not persisted');
      const row = {...packageRow(userId, body.requestId), transaction: body.transaction, documents: [...body.documents],
        clientInfo: {parties: body.nativeClientInfo.parties.map(party => ({...party, role: body.transaction})), propertyAddress: body.nativeClientInfo.propertyAddress}};
      if (f.rows.size) row.id = 'eeeeeeee-eeee-4eee-8eee-' + String(f.rows.size).padStart(12, '0');
      f.rows.set(userId + ':' + body.requestId, row); if (f.flags.lost) throw Error('PRIVATE');
    }
    const row = body.packageId ? [...f.rows.values()].find(row => row.ownerUserId === userId && row.id === body.packageId) || null : f.rows.get(userId + ':' + body.requestId) || null;
    if (body.action === 'update_native_document_package_draft') {
      if (!row || row.version !== body.expectedVersion || row.status !== 'draft' || row.sent || row.deliveryTracked || row.deliveryReserved) return Response.json({error: 'PRIVATE'}, {status: 409});
      const validated = packageServer({action: 'validate_agent_document_package_draft', transaction: row.transaction, documents: row.documents, clientInfo: body.nativeClientInfo});
      if (validated.status !== 200) return Response.json(validated.value, {status: validated.status});
      row.clientInfo = validated.value.draft.clientInfo; row.version++;
      if (f.flags.lost) throw Error('PRIVATE');
    }
    if (f.flags.failReadAfterWrite && row) return Response.json({error: 'PRIVATE'}, {status: 503});
    return Response.json({ok: true, ...capabilities, ...(body.packageId ? {packageId: body.packageId} : {requestId: body.requestId}), package: row});
  }};
  const createRuntime = () => createNativePackageRuntime({client, secureStore, uuid: {v4: f.adapters.createRequestId}, apiOptions, timeoutMs});
  const runtime = createRuntime();
  return {...f, client, secureStore, apiOptions, storageCalls, requests, createRuntime, runtime,
    session: (more = {}) => runtime.createSession({userId: owner, isCurrent: () => f.flags.current, ...more}),
    setAuthOwner: value => authOwner = value, expectedPackageId: packageId};
}
