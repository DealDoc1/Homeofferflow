import {createPackageCreateRecovery} from './package-create-recovery.mjs';
import {createNativeDocumentPackageDraft, loadNativeDocumentPackageAttempt, loadNativeDocumentPackageDraft, loadNativePackageCapabilities, validateNativePackageDetails, updateNativeDocumentPackageDraft, loadNativePackagePreparation, validateNativePackagePreparation, loadNativePackageReview, loadNativePackagePdf, sendNativeDocumentPackage, loadNativePackageDelivery, checkNativePackageDelivery, loadNativePackageRecoveryReview, loadNativePackageRecoveryPdf, recoverNativeDocumentPackage, projectNativePackageRecoveryReview, loadNativePackageHistory, loadNativeCompletedPackagePdf} from '../api/custom-document-packages.mjs';
import {createPackageDocumentReview} from './package-document-review.mjs';
import {createPackageHistory} from './package-history.mjs';
import {createPackageDelivery} from './package-delivery.mjs';

export function createNativePackageRuntime({client, secureStore, uuid, addressRuntime, pdfPreview, apiOptions = {}, timeoutMs = 30000}) {
  if (!client?.auth || !secureStore?.getItemAsync || !secureStore?.setItemAsync || !secureStore?.deleteItemAsync || secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY === undefined || typeof uuid?.v4 !== 'function') throw TypeError('Native package authentication, device-only storage and UUID adapters are required.');
  const options = {keychainService: 'homeofferflow.package-create-requests', keychainAccessible: secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
  const storage = {getItem: key => secureStore.getItemAsync(key, options), setItem: (key, value) => secureStore.setItemAsync(key, value, options), removeItem: key => secureStore.deleteItemAsync(key, options)};
  return Object.freeze({createSession({userId, isCurrent}) {
    if (typeof isCurrent !== 'function' || typeof userId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId) || userId === '00000000-0000-0000-0000-000000000000') throw TypeError('A fixed native account context is required.');
    let active = true, addressLookup; const reviews = new Set();
    const current = () => active && isCurrent();
    const guards = more => ({...apiOptions, ...more, isCurrent: () => current() && (more?.isCurrent?.() ?? true)});
    const recovery = createPackageCreateRecovery({storage, laneOwner: secureStore, timeoutMs, createRequestId: () => uuid.v4(),
      verifyCapabilities: (owner, more) => loadNativePackageCapabilities(client, owner, guards(more)),
      createDraft: (owner, input, more) => createNativeDocumentPackageDraft(client, owner, input, guards(more)),
      loadAttempt: (owner, requestId, more) => loadNativeDocumentPackageAttempt(client, owner, requestId, guards(more))});
    const context = {userId, isCurrent: current};
    return Object.freeze({isCurrent: current, save: input => recovery.save(context, input),
      validateDetails: input => validateNativePackageDetails(client, userId, input, guards()),
      update: input => updateNativeDocumentPackageDraft(client, userId, input, guards()),
      loadSaved: id => loadNativeDocumentPackageDraft(client, userId, id, guards()),
      loadPreparation: input => loadNativePackagePreparation(client, userId, input, guards()),
      validatePreparation: input => validateNativePackagePreparation(client, userId, input, guards()),
      createHistory() {
        if (!current()) throw Error('The account changed.');
        const model = createPackageHistory({userId, isCurrent: current, services: {
          loadPage: cursor => loadNativePackageHistory(client, userId, cursor, guards()),
          loadSaved: id => loadNativeDocumentPackageDraft(client, userId, id, guards())
        }});
        const tracked = Object.freeze({...model, async dispose() {reviews.delete(tracked); await model.dispose();}});
        reviews.add(tracked); return tracked;
      },
      createDelivery({packageId, receipt = null}) {
        if (!current()) throw Error('The account changed.');
        const model = createPackageDelivery({userId, packageId, receipt, isCurrent: current, services: {
          ...(pdfPreview?.open && pdfPreview?.clear ? {
            loadCompletedPdf: attempt => loadNativeCompletedPackagePdf(client, userId, attempt, guards({timeoutMs: 150000})),
            preview: options => pdfPreview.open(options), clearPreview: () => pdfPreview.clear()
          } : {}),
          loadAttempt: id => loadNativePackageDelivery(client, userId, id, guards()),
          checkAttempt: input => checkNativePackageDelivery(client, userId, input, guards({timeoutMs: 90000})),
          loadReview: input => loadNativePackageReview(client, userId, input, guards({timeoutMs: 90000})),
          loadRecoveryReview: input => loadNativePackageRecoveryReview(client, userId, input, guards({timeoutMs: 90000})),
          recover: (review, confirmation) => recoverNativeDocumentPackage(client, userId, review, confirmation, guards({timeoutMs: 150000})),
          send: (review, confirmation) => sendNativeDocumentPackage(client, userId, review, confirmation, guards({timeoutMs: 150000}))
        }});
        const tracked = Object.freeze({...model, async dispose() {reviews.delete(tracked); await model.dispose();}});
        reviews.add(tracked); return tracked;
      },
      createDocumentReview(input, {acknowledgeViewed} = {}) {
        if (!current() || !pdfPreview?.open || !pdfPreview?.clear) throw Error('The native PDF viewer is unavailable.');
        const model = createPackageDocumentReview({userId, input, isCurrent: current, services: {
          loadReview: input => loadNativePackageReview(client, userId, input, guards({timeoutMs: 90000})),
          loadSaved: id => loadNativeDocumentPackageDraft(client, userId, id, guards()),
          loadPdf: (review, index) => loadNativePackagePdf(client, userId, review, index, guards({timeoutMs: 90000})),
          ...(typeof acknowledgeViewed === 'function' ? {acknowledgeViewed} : {}),
          preview: options => pdfPreview.open(options), clearPreview: () => pdfPreview.clear()
        }});
        const tracked = Object.freeze({...model, async dispose() {reviews.delete(tracked); await model.dispose();}});
        reviews.add(tracked); return tracked;
      },
      createRecoveryDocumentReview(input, {acknowledgeViewed} = {}) {
        if (!current() || !pdfPreview?.open || !pdfPreview?.clear) throw Error('The native PDF viewer is unavailable.');
        const model = createPackageDocumentReview({userId, input, isCurrent: current, projectReview: projectNativePackageRecoveryReview, services: {
          loadReview: input => loadNativePackageRecoveryReview(client, userId, input, guards({timeoutMs: 90000})),
          loadSaved: id => loadNativeDocumentPackageDraft(client, userId, id, guards()),
          loadPdf: (review, index) => loadNativePackageRecoveryPdf(client, userId, review, index, guards({timeoutMs: 90000})),
          ...(typeof acknowledgeViewed === 'function' ? {acknowledgeViewed} : {}),
          preview: options => pdfPreview.open(options), clearPreview: () => pdfPreview.clear()
        }});
        const tracked = Object.freeze({...model, async dispose() {reviews.delete(tracked); await model.dispose();}});
        reviews.add(tracked); return tracked;
      },
      createAddressLookup() {if (!current()) return undefined; if (!addressLookup) addressLookup = addressRuntime?.createAddressLookup?.({userId, isCurrent: current}); return addressLookup;},
      acknowledgeVisible: saved => recovery.acknowledgeVisible(context, saved),
      recover: () => recovery.recover(context), acknowledge: receipt => recovery.acknowledge(context, receipt),
      dispose() {active = false; addressLookup = undefined; for (const review of reviews) void review.dispose().catch(() => {}); reviews.clear();}});
  }});
}
