import assert from 'node:assert/strict';
import {createNativePackageBindings} from '../../src/packages/native-package-bindings.mjs';
import {createPackagePreparationScreen} from '../../src/packages/package-preparation-screen.mjs';
import {nativePackageRuntimeFixture} from './native-package-runtime-fixture.mjs';
import {packageDetailsHost} from './package-client-details-host.mjs';
import {owner, reference, details} from './package-create-recovery-fixture.mjs';
import {deliveryStates} from './package-delivery-fixture.mjs';
const formRuntime = {supports: () => true, open() {throw Error('No interview');}};
export async function visibleHistoryFixture() {
  const f = nativePackageRuntimeFixture(); f.uuid = {v4: f.adapters.createRequestId}; let visible = true;
  const saved = (await f.session().save(details())).package, fetch = f.apiOptions.fetchImpl;
  f.apiOptions.fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.action === 'get_native_document_package_attempt' && f.flags.checkGate) await f.flags.checkGate;
    if (body.action === 'get_native_document_package_preparation') {
      f.requests.push(body); const row = f.rows.get(owner + ':' + reference);
      return Response.json({ok: true, ...deliveryStates.plan, packageId: row.id, expectedVersion: row.version, package: row, candidates: []});
    }
    return fetch(url, init);
  };
  let bound, flow;
  const hub = packageDetailsHost({}, {onClose() {}}, ui => {
    bound = createNativePackageBindings({...ui, ...f, RepresentationWorkspace: 'RepresentationWorkspace', ListingWorkspace: 'ListingWorkspace'});
    flow = bound.createFlow({userId: owner, isCurrent: () => f.flags.current, isVisible: () => visible, formRuntime});
    return props => bound.Hub({flow, onClose: props.onClose});
  });
  const history = flow.getSnapshot().model; assert.equal(flow.openSaved({package: saved}, history), true); hub.render();
  const element = hub.nodes.find(row => row.type.name === 'PackagePreparationWorkspace'); assert.ok(element);
  const screen = packageDetailsHost(element.props.model, element.props, createPackagePreparationScreen); await screen.flush();
  const layout = () => screen.nodes.find(row => typeof row.props.onLayout === 'function').props.onLayout();
  return {...f, saved, flow, bound, hub, screen, layout, setVisible: value => {visible = value;}, close() {screen.unmount(); hub.unmount(); flow.dispose();}};
}
