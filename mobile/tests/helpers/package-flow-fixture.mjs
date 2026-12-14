import {createNativePackageBindings} from '../../src/packages/native-package-bindings.mjs';
import {packageDetailsHost} from './package-client-details-host.mjs';
import {packageDeliveryFixture, deliveryOwner} from './package-delivery-fixture.mjs';
export const formRuntime = {supports: () => true, open: async () => {throw Error('No interview opened');}};
export function bindings(f) {
  let result; const dummy = {isCurrent: () => true, getSnapshot: () => ({}), subscribe: () => () => {}, dispose() {}};
  const ui = packageDetailsHost(dummy, {}, props => {result = createNativePackageBindings({...props, ...f,
    uuid: f.uuid || {v4: () => 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}, RepresentationWorkspace: 'RepresentationWorkspace', ListingWorkspace: 'ListingWorkspace', ConsumerWorkspace: 'ConsumerWorkspace'}); return () => null;});
  return {bindings: result, ui};
}
export function deliveryFlow({tracked = true} = {}) {
  const f = packageDeliveryFixture({statusOnly: true, recovery: tracked}); if (!tracked) f.flags.attempt = 'empty';
  const fetch = f.apiOptions.fetchImpl;
  f.apiOptions.fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.action === 'list_native_document_packages') {
      f.requests.push(body); const saved = f.scenarios[f.flags.attempt].package;
      const summary = {...saved, clientNames: saved.clientInfo.parties.map(row => row.name), propertyAddress: saved.clientInfo.propertyAddress,
        updatedAt: new Date(saved.updatedAt).toISOString().replace(/\.\d{3}Z$/, '.000000Z')};
      return Response.json({ok: true, nativePackageDraftVersion: 1, nativePackageHistoryVersion: 1, ownerUserId: deliveryOwner,
        packages: [summary], pageSize: 10, hasMore: false, nextCursor: null});
    }
    return fetch(url, init);
  };
  const bound = bindings(f), flow = bound.bindings.createFlow({userId: deliveryOwner, isCurrent: () => f.flags.current, formRuntime});
  return {...f, ...bound, flow};
}
