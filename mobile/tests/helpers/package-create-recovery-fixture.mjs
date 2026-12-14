import {createPackageCreateRecovery} from '../../src/packages/package-create-recovery.mjs';
export const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', reference = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', packageId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export const key = 'hof.package-create.' + owner;
export const details = () => ({transaction: 'buyer', documents: ['TXR-1507'], clientInfo: {parties: [{name: 'QA Buyer', email: 'qa@example.test'}], propertyAddress: ''}});
export const capabilities = {nativePackageDraftVersion: 1, createRequestRecovery: true, clientDetailsVersion: 1, nativePackageUpdateVersion: 1};
export const packageRow = (userId = owner, requestId = reference) => ({id: packageId, ownerUserId: userId, requestId,
  transaction: 'buyer', documents: ['TXR-1507'], clientInfo: {parties: [{name: 'QA Buyer', email: 'qa@example.test', role: 'buyer'}], propertyAddress: ''},
  status: 'draft', version: 1, saved: true, sent: false, deliveryTracked: false, deliveryReserved: false,
  createdAt: '2026-12-09T20:00:00Z', updatedAt: '2026-12-09T20:00:00Z'});
export function packageRecoveryFixture({timeoutMs = 30000} = {}) {
  const values = new Map(), rows = new Map(), calls = [];
  const flags = {current: true, capable: true, lost: false, failReadAfterWrite: false, failWrite: false, skipWrite: false, failDelete: false, storeGate: null, deleteGate: null, capabilityGate: null}; let ids = 0;
  const storage = {getItem: async key => {calls.push({kind: 'get', key}); return values.get(key) ?? null;},
    setItem: async (key, value) => {calls.push({kind: 'set', key, value}); if (flags.storeGate) await flags.storeGate; if (flags.failWrite) throw Error('PRIVATE'); if (!flags.skipWrite) values.set(key, value);},
    removeItem: async key => {calls.push({kind: 'remove', key}); if (flags.deleteGate) await flags.deleteGate; if (flags.failDelete) throw Error('PRIVATE'); values.delete(key);}};
  const adapters = {storage, timeoutMs, createRequestId: () => {ids++; return ids === 1 ? reference : `bbbbbbbb-bbbb-4bbb-8bbb-${String(ids).padStart(12, '0')}`;},
    verifyCapabilities: async (_, options) => {calls.push({kind: 'capability'}); if (flags.capabilityGate) await flags.capabilityGate; options.isCurrent(); return flags.capable ? capabilities : {};},
    loadAttempt: async (userId, requestId, options) => {calls.push({kind: 'lookup', userId, requestId}); options.isCurrent(); if (flags.failReadAfterWrite && rows.has(userId + ':' + requestId)) throw Error('PRIVATE'); return structuredClone(rows.get(userId + ':' + requestId) || null);},
    createDraft: async (userId, input, options) => {calls.push({kind: 'create', userId, input: structuredClone(input)}); options.isCurrent(); if (values.get('hof.package-create.' + userId) !== input.requestId) throw Error('Reference not persisted');
      const row = packageRow(userId, input.requestId); rows.set(userId + ':' + input.requestId, row); if (flags.lost) throw Error('PRIVATE'); return structuredClone(row);},
  };
  return {values, rows, calls, flags, storage, adapters, context: {userId: owner, isCurrent: () => flags.current},
    create: more => createPackageCreateRecovery({...adapters, ...more}), ids: () => ids};
}
