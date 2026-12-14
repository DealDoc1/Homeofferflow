import assert from 'node:assert/strict';
import {createNativeDisclosureRuntime} from '../../src/disclosure/native-disclosure-runtime.mjs';
import {disclosureDraftId} from '../../src/api/disclosure-drafts.mjs';
import {owner, sourceId, requestId, uuidV5} from './representation-fixtures.mjs';
export {owner, sourceId, requestId};
export const waterId = '44444444-4444-4444-8444-444444444444';
export const id = disclosureDraftId(owner, requestId, uuidV5);
export function disclosureRuntimeFixture(runtimeOptions = {}) {
  const values = new Map(), records = new Map(), writes = [], calls = [], removes = [];
  const flags = {current: true, authOwner: owner, lost: false, retired: false, version: 1, sourceRevision: 'qa-main', storageFail: false, wrongStored: false};
  let ids = 0;
  const store = {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
    async getItemAsync(key, options) {assert.deepEqual(options, {keychainService: 'homeofferflow.disclosure-create-requests', keychainAccessible: 'device-only'}); return values.get(key) ?? null;},
    async setItemAsync(key, value, options) {assert.equal(options.keychainAccessible, 'device-only'); writes.push({key, value}); if (flags.storageFail) throw Error('PRIVATE'); values.set(key, flags.wrongStored ? sourceId : value);},
    async deleteItemAsync(key, options) {assert.equal(options.keychainAccessible, 'device-only'); removes.push(key); if (flags.deleteFail) throw Error('PRIVATE removal failed'); values.delete(key);},
  };
  const client = {auth: {getSession: async () => ({data: {session: {access_token: 'fictional', user: {id: flags.authOwner}}}})}};
  const sources = () => [{id: sourceId, form_code: 'TREC-55-1', source_revision: flags.sourceRevision, status: 'approved', authorization_attested: true},
    {id: waterId, form_code: 'TREC-61-0', source_revision: 'qa-water', status: 'approved', authorization_attested: true}];
  const fetchImpl = async (url, init) => {
    assert.equal(new URL(url).origin, 'https://www.homeofferflow.com'); assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'error');
    const body = init.body ? JSON.parse(init.body) : null; calls.push(body);
    if (!body) return Response.json({nativeDisclosureDraftVersion: flags.version, sources: flags.retired ? [] : sources()});
    if (body.action === 'list_native_disclosure_drafts') return Response.json({nativeDisclosureHistoryVersion: 1,
      items: [...records.values()].filter(row => row.userId === flags.authOwner).sort((a,b) => b.id.localeCompare(a.id)).map(row => ({id: row.id, userId: row.userId,
        propertyAddress: row.intake.propertyAddress, sellerNames: row.intake.sellerNames, status: row.status,
        createdAt: row.version, version: row.version})), nextCursor: null});
    let draft;
    if (body.action === 'create_native_disclosure_draft') {
      const draftId = disclosureDraftId(flags.authOwner, body.requestId, uuidV5);
      if (!records.has(draftId)) records.set(draftId, {id: draftId, userId: flags.authOwner, intake: body.intake,
        sourceRevision: body.expectedSourceRevision, waterSourceRevision: body.expectedWaterSourceRevision, version: '2026-12-09T20:00:00Z', status: 'draft', editable: true});
      draft = records.get(draftId); if (flags.lost) throw Error('PRIVATE lost response');
    } else if(body.action==='update_native_disclosure_draft') {
      draft=records.get(body.draftId);
      if(flags.editRace)draft.version='2026-12-09T22:00:00Z';
      if(!draft?.editable||draft.version!==body.expectedVersion)return Response.json({nativeDisclosureDraftVersion:1},{status:409});
      draft={...draft,intake:body.intake,version:'2026-12-09T21:00:00Z'};records.set(draft.id,draft);
      if(flags.lostEdit)throw Error('PRIVATE lost update');
    } else {assert.equal(body.action, 'get_native_disclosure_draft'); draft = records.get(body.draftId) || null;}
    return Response.json({nativeDisclosureDraftVersion: 1, workflowActivated: false, draft});
  };
  const addressRuntime = {createAddressLookup: ({userId, isCurrent}) => ({userId, isCurrent, marker: 'Google address adapter'})};
  const config = {client, secureStore: store, uuid: {v4: () => {ids++; return ids === 1 ? requestId : '66666666-6666-4666-8666-' + ids.toString(16).padStart(12, '0');}, v5: uuidV5}, addressRuntime,
    apiOptions: {fetchImpl}, ...runtimeOptions};
  const runtime = createNativeDisclosureRuntime(config);
  const session = () => runtime.createSession({userId: owner, isCurrent: () => flags.current});
  const open = async () => {const s = session(); await s.loadSources(); await s.recover(); const model = s.createInterview(); model.set('propertyAddress', '2 Fictional QA Road'); model.set('sellerOne', 'QA José 李'); return {s, model};};
  return {runtime, config, store, client, flags, values, records, writes, calls, removes, session, open, ids: () => ids,
    creates: () => calls.filter(body => body?.action === 'create_native_disclosure_draft').length};
}
