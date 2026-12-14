import {createPackageFlow} from './package-flow.mjs';
import {createPackageHub} from './package-hub.mjs';
import {createDocumentPackageLibrary} from './document-package-library.mjs';
import {createDocumentPackageLibraryScreen} from './document-package-library-screen.mjs';
import {loadDocumentPackageCatalog, validateDocumentPackageSelection} from '../api/custom-document-packages.mjs';
import {createNativeAddressInput} from '../interview/address-input.mjs';
import {createNativePackageRuntime} from './native-package-runtime.mjs';
import {createPackageClientDetails} from './package-client-details.mjs';
import {createPackageClientDetailsScreen} from './package-client-details-screen.mjs';
import {createPackagePreparation} from './package-preparation.mjs';
import {createPackagePreparationScreen} from './package-preparation-screen.mjs';
import {createPackageFormRuntime} from './package-form-runtime.mjs';
import {createPackagePreparationWorkspace} from './package-preparation-workspace.mjs';
import {createPackageDocumentReviewScreen} from './package-document-review-screen.mjs';
import {createPackageHistoryScreen} from './package-history-screen.mjs';
import {createPackageDeliveryScreen} from './package-delivery-screen.mjs';

export function createNativePackageBindings({client, secureStore, uuid, addressRuntime, pdfPreview, apiOptions, timeoutMs, RepresentationWorkspace, ListingWorkspace, ConsumerWorkspace, DisclosureWorkspace, createDisclosureWorkspace, ...ui}) {
  const runtime = createNativePackageRuntime({client, secureStore, uuid, addressRuntime, pdfPreview, apiOptions, timeoutMs});
  const AddressInput = createNativeAddressInput(ui);
  const PreparationScreen = createPackagePreparationScreen(ui);
  const DocumentReviewScreen = createPackageDocumentReviewScreen(ui);
  const DeliveryScreen = createPackageDeliveryScreen(ui);
  const createHistory = ({userId, isCurrent}) => {
    const session = runtime.createSession({userId, isCurrent});
    try {const model = session.createHistory(); return Object.freeze({...model,
      async dispose() {try {await model.dispose();} finally {session.dispose();}}});}
    catch (failure) {session.dispose(); throw failure;}
  };
  const createDelivery = ({userId, packageId, receipt = null, isCurrent}) => {
    const session = runtime.createSession({userId, isCurrent});
    try {const model = session.createDelivery({packageId, receipt}); return Object.freeze({...model,
      async dispose() {try {await model.dispose();} finally {session.dispose();}}});}
    catch (failure) {session.dispose(); throw failure;}
  };
  const createDocumentReview = ({userId, input, isCurrent, acknowledgeViewed}) => {
    const session = runtime.createSession({userId, isCurrent});
    try {const model = session.createDocumentReview(input, {acknowledgeViewed}); return Object.freeze({...model,
      async dispose() {try {await model.dispose();} finally {session.dispose();}}});}
    catch (failure) {session.dispose(); throw failure;}
  };
  const createRecoveryDocumentReview = ({userId, input, isCurrent, acknowledgeViewed}) => {
    const session = runtime.createSession({userId, isCurrent});
    try {const model = session.createRecoveryDocumentReview(input, {acknowledgeViewed}); return Object.freeze({...model,
      async dispose() {try {await model.dispose();} finally {session.dispose();}}});}
    catch (failure) {session.dispose(); throw failure;}
  };
  const bindings = {runtime,
    async acknowledgeVisiblePackage({userId, isCurrent, package: saved}) {
      const session = runtime.createSession({userId, isCurrent});
      try {return await session.acknowledgeVisible(saved);} finally {session.dispose();}
    }, LibraryScreen: createDocumentPackageLibraryScreen(ui),
    createLibrary({userId, isCurrent, initialSelection = null}) {
      return createDocumentPackageLibrary({isCurrent, initialSelection,
        loadCatalog: () => loadDocumentPackageCatalog(client, userId, {...apiOptions, isCurrent}),
        validateSelection: input => validateDocumentPackageSelection(client, userId, input, {...apiOptions, isCurrent})});
    }, HistoryScreen: createPackageHistoryScreen(ui), createHistory, DetailsScreen: createPackageClientDetailsScreen({...ui, AddressInput}), PreparationScreen, DocumentReviewScreen, DeliveryScreen,
    createDocumentReview, createRecoveryDocumentReview, createDelivery,
    Workspace: RepresentationWorkspace && ListingWorkspace ? createPackagePreparationWorkspace({React: ui.React, PreparationScreen, RepresentationWorkspace, ListingWorkspace, ConsumerWorkspace, DisclosureWorkspace, createDisclosureWorkspace,
      DocumentReviewScreen: pdfPreview ? DocumentReviewScreen : undefined, createDocumentReview: pdfPreview ? createDocumentReview : undefined,
      createRecoveryDocumentReview: pdfPreview ? createRecoveryDocumentReview : undefined, DeliveryScreen, createDelivery}) : undefined,
    createFormRuntime: options => createPackageFormRuntime({...options, packageRuntime: runtime}),
    createPreparation({userId, package: saved, isCurrent}) {
      const session = runtime.createSession({userId, isCurrent});
      try {return createPackagePreparation({userId, package: saved, session});}
      catch (failure) {session.dispose(); throw failure;}
    },
    createDetails({userId, selection, isCurrent}) {
      const session = runtime.createSession({userId, isCurrent});
      try {return createPackageClientDetails({userId, selection, session});}
      catch (failure) {session.dispose(); throw failure;}
    }};
  return Object.freeze({...bindings, Hub: createPackageHub({...ui, bindings}),
    createFlow: options => createPackageFlow({...options, bindings})});
}
