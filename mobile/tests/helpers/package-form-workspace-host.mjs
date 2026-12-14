import {packageDetailsHost} from './package-client-details-host.mjs';
import {createPackagePreparationWorkspace} from '../../src/packages/package-preparation-workspace.mjs';
import {owner} from './package-form-fixture.mjs';
export function packageFormWorkspaceHost(fixture) {
  const model = fixture.model();
  const host = packageDetailsHost(model, {userId: owner, formRuntime: fixture.runtime, onBack() {}},
    ui => createPackagePreparationWorkspace({React: ui.React, PreparationScreen: 'PreparationScreen', RepresentationWorkspace: 'RepresentationWorkspace', ListingWorkspace: 'ListingWorkspace', ConsumerWorkspace: 'ConsumerWorkspace'}));
  host.preparation = () => host.nodes.find(row => row.type === 'PreparationScreen');
  host.form = () => host.nodes.find(row => ['RepresentationWorkspace', 'ListingWorkspace', 'ConsumerWorkspace'].includes(row.type));
  return host;
}
