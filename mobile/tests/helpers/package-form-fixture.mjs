import {createPackageFormRuntime} from '../../src/packages/package-form-runtime.mjs';
import {createPackagePreparation} from '../../src/packages/package-preparation.mjs';
import {nativeDeliveryRuntimeFixture} from './native-representation-delivery-runtime-fixture.mjs';
import {listingSaveFixture} from './listing-save-fixture.mjs';
import {owner, sourceId, interviewValues} from './representation-fixtures.mjs';
export {owner, interviewValues};
export function packageFormFixture(code = 'TXR-1507', options = {}) {
  const rep = nativeDeliveryRuntimeFixture(), listing = listingSaveFixture(), calls = [], flags = {current: true, canPrepare: true};
  const saved = {id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ownerUserId: owner, requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    transaction: code === 'TXR-1101' ? 'seller' : code === 'TXR-1102' ? 'landlord' : 'buyer', documents: [code],
    clientInfo: {parties: [{name: 'QA Client 李', email: 'qa@example.test', role: code === 'TXR-1101' ? 'seller' : code === 'TXR-1102' ? 'landlord' : 'buyer'}], propertyAddress: '2 Fictional QA Road'},
    version: 1, status: 'draft', createdAt: '2026-12-09T20:00:00Z', updatedAt: '2026-12-09T20:00:00Z', saved: true, sent: false, deliveryTracked: false, deliveryReserved: false};
  const plan = () => ({package: structuredClone(saved), canPrepare: flags.canPrepare, selectionValid: true,
    documents: saved.documents.map(code => ({code, name: code})), candidates: []});
  const packageRuntime = {createSession({userId, isCurrent}) {
    let active = true; const current = () => active && isCurrent();
    const check = () => {if (!current() || userId !== owner) throw Error('Account changed');};
    return {isCurrent: current, loadSaved: async id => {check(); calls.push({kind: 'owned', id}); return structuredClone(saved);},
      loadPreparation: async input => {check(); calls.push({kind: 'plan', input}); return plan();},
      validatePreparation: async () => {throw Error('No selected forms');}, dispose() {active = false;}};
  }};
  const runtime = createPackageFormRuntime({packageRuntime, representationRuntime: options.representationRuntime || rep.runtime, listingRuntime: listing.runtime, consumerRuntime: options.consumerRuntime});
  return {runtime, saved, calls, flags, rep, listing, sourceId,
    open: extra => runtime.open({userId: owner, package: structuredClone(saved), documentCode: code, isCurrent: () => flags.current, ...extra}),
    model: () => createPackagePreparation({userId: owner, package: saved, session: packageRuntime.createSession({userId: owner, isCurrent: () => flags.current})})};
}
