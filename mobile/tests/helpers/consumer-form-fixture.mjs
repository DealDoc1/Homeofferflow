import {createHash} from 'node:crypto';
import {createNativeConsumerRuntime} from '../../src/consumer/native-consumer-runtime.mjs';
import {standaloneDraftId} from '../../src/data/standalone-draft-id.mjs';
import {owner, sourceId, requestId, uuidV5} from './representation-fixtures.mjs';
export {owner, sourceId, requestId};
export const consumerValues = {'TXR-1506': {consumerOne: 'QA José 李', consumerRole: 'buyer', additionalNotice: 'Confirmed QA notice', signerPlan: 'consumers_and_associate', noticeAcknowledgment: true},
  'TXR-1508': {customerOne: 'QA José 李', propertyAddress: '2 Fictional QA Road', otherBroker1: 'no', signerPlan: 'associate_and_clients', unrepresentedAcknowledgment: true}};
export function consumerFormFixture() {
  const values = new Map(), rows = new Map(), requests = [], storageCalls = [], flags = {current: true, version: 1, lost: false, failRead: false, storeGate: null}; let ids = 0, authOwner = owner;
  const secureStore = {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
    getItemAsync: async (key, options) => {storageCalls.push({kind: 'get', key, options}); return values.get(key) ?? null;},
    setItemAsync: async (key, value, options) => {storageCalls.push({kind: 'set', key, value, options}); if (flags.storeGate) await flags.storeGate; values.set(key, value);},
    deleteItemAsync: async (key, options) => {storageCalls.push({kind: 'remove', key, options}); values.delete(key);}};
  const client = {auth: {getSession: async () => ({data: {session: {user: {id: authOwner}, access_token: 'fictional'}}})}};
  const sources = ['TXR-1506', 'TXR-1508', 'TREC-62-0', 'TREC-38-8'].map((form_code, index) => ({id: index ? '44444444-4444-4444-8444-444444444444' : sourceId,
    form_code, source_revision: 'consumer-qa-v1', status: 'approved', authorization_attested: true}));
  const apiOptions = {fetchImpl: async (url, init) => {
    if (new URL(url).origin !== 'https://www.homeofferflow.com') throw Error('Unexpected origin');
    const body = init.body ? JSON.parse(init.body) : null; requests.push({url, body});
    if(!body&&new URL(url).searchParams.has('preview_agreement'))return new Response('%PDF-fictional-native-consumer',{headers:{'Content-Type':'application/pdf'}});
    if (!body) return Response.json({nativeStandaloneDraftVersion: flags.version, sources});
    if (body.action === 'create_native_standalone_draft') {
      const id = standaloneDraftId(authOwner, body.requestId, uuidV5), fingerprint = createHash('sha256').update(JSON.stringify(body)).digest('hex');
      if (rows.has(id) && rows.get(id).creationFingerprint !== fingerprint) return Response.json({error: 'PRIVATE'}, {status: 409});
      if (!rows.has(id)) rows.set(id, {id, userId: authOwner, formCode: body.formCode, sourceId: body.formSourceId, sourceRevision: body.expectedSourceRevision,
        clientNames: [...body.clientNames], answers: structuredClone(body.answers), version: '2026-12-09T20:00:00Z', status: 'draft', signingStatus: null,
        documentId: null, deliveryReserved: false, canEdit: true, creationFingerprint: fingerprint});
      if (flags.lost) {flags.lost = false; throw Error('PRIVATE');}
      return Response.json({nativeStandaloneDraftVersion: 1, agreement: rows.get(id)}, {status: 201});
    }
    if(body.action==='update_native_standalone_draft'){
      const row=rows.get(body.agreementId);
      if(!row||row.userId!==authOwner||row.documentId||row.deliveryReserved)return Response.json({error:'PRIVATE'},{status:403});
      if(row.version!==body.expectedVersion)return Response.json({error:'PRIVATE'},{status:409});
      row.clientNames=[...body.clientNames];row.answers=structuredClone(body.answers);row.version='2026-12-10T20:00:00Z';
      if(flags.lost){flags.lost=false;throw Error('PRIVATE');}
      return Response.json({nativeStandaloneDraftVersion:1,agreement:row});
    }
    if (body.action !== 'get_native_standalone_draft') throw Error('Unexpected action');
    if (flags.failRead) return Response.json({error: 'PRIVATE'}, {status: 503});
    const row = rows.get(body.agreementId); return Response.json({nativeStandaloneDraftVersion: flags.version, agreement: row?.userId === authOwner ? row : null});
  }};
  const uuid = {v4: () => {ids++; return ids === 1 ? requestId : `33333333-3333-4333-8333-${String(ids).padStart(12, '0')}`;}, v5: uuidV5};
  const addressCalls = [], addressRuntime = {createAddressLookup: context => {addressCalls.push(context); return {...context, available: async () => false};}};
  const createRuntime = extra => createNativeConsumerRuntime({client, secureStore, uuid, addressRuntime, apiOptions, ...extra});
  const runtime = createRuntime();
  return {runtime, createRuntime, client, secureStore, uuid, apiOptions, sources, values, rows, requests, storageCalls, flags, addressCalls, ids: () => ids,
    session: (extra = {}) => runtime.createSession({userId: owner, isCurrent: () => flags.current, ...extra}), setOwner: id => authOwner = id,
    async interview(session, code = 'TXR-1506') {await session.loadSources(); await session.recover(code); const model = session.createInterview(code);
      for (const [name, value] of Object.entries(consumerValues[code])) model.set(name, value); return model;}};
}
