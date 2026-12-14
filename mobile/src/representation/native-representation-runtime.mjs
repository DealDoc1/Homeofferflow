import {createRepresentationDeliveryRecovery} from '../data/representation-delivery-recovery.mjs';
import {createRepresentationDeliveryReview} from './representation-delivery-review.mjs';
import { loadRepresentationCatalog, loadRepresentationIabs, saveRepresentationDraft, loadRepresentationDraft, loadRepresentationPdf, representationDraftId, loadRepresentationSigningReview, prepareRepresentationDelivery, loadConfirmedRepresentationPdf, sendRepresentationPacket, checkRepresentationSigningStatus, prepareRepresentationRecovery, loadRepresentationRecoveryPdf, recoverRepresentationPacket } from '../api/representation-drafts.mjs';
import {createRepresentationDocumentReview} from './representation-document-review.mjs';
import { createRepresentationCreateRecovery } from '../data/representation-create-recovery.mjs';
import { createRepresentationInterviewModel } from './representation-interview-model.mjs';
import { accountChangedError } from '../auth/session-recovery-fetch.mjs';
// One runtime owns the shared secure-storage adapter and its pending work lanes.
export function createNativeRepresentationRuntime({
  client,
  secureStore,
  uuid,
  addressRuntime,
  apiOptions = {}
}) {
  if (!client?.auth || !secureStore?.getItemAsync || !secureStore?.setItemAsync || !secureStore?.deleteItemAsync || secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY === undefined || typeof uuid?.v4 !== 'function' || typeof uuid?.v5 !== 'function') throw new TypeError('Native representation auth, storage and UUID adapters are required.');
  const options = {
    keychainService: 'homeofferflow.representation-create-requests',
    keychainAccessible: secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  };
  const storage = {
    getItem: key => secureStore.getItemAsync(key, options),
    setItem: (key, value) => secureStore.setItemAsync(key, value, options),
    removeItem: key => secureStore.deleteItemAsync(key, options)
  };
  const deliveryRecovery = createRepresentationDeliveryRecovery({storage});
  return Object.freeze({
    createSession({
      userId,
      isCurrent
    }) {
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId || '') || typeof isCurrent !== 'function') throw new TypeError('A fixed native account context is required.');
      let active = true,
        sources = [],
        selection = null,
        model = null,
        addressLookup;
      const reviews = new Set();
      let packetOptions = null;
      const current = () => active && isCurrent(),
        check = () => {
          if (!current()) throw accountChangedError();
        };
      const guards = more => ({
        ...apiOptions,
        ...more,
        isCurrent: () => current() && (more?.isCurrent?.() ?? true)
      });
      const recovery = createRepresentationCreateRecovery({
        laneOwner: secureStore,
        storage,
        createRequestId: () => uuid.v4(),
        uuidV5: (name, namespace) => uuid.v5(name, namespace),
        saveAgreement: (owner, input, more) => saveRepresentationDraft(client, owner, input, {
          ...guards(more),
          uuidV5: (name, namespace) => uuid.v5(name, namespace)
        }),
        loadAgreement: (owner, id, more) => loadRepresentationDraft(client, owner, id, guards(more))
      });
      const catalogWithDocuments = async () => {
        check();
        const catalog = await loadRepresentationCatalog(client, userId, guards());
        check();
        let documents = null;
        if (catalog.packetEnabled) {
          let iabs = null, iabsError = false;
          try {iabs = await loadRepresentationIabs(client, userId, guards());}
          catch (error) {
            if (['account_changed','session_expired','session_refresh_timeout'].includes(error?.code)) throw error;
            iabsError = true;
          }
          check();
          documents = {enabled:true,noticeSource:catalog.noticeSource,iabs,iabsError};
        }
        return {catalog,documents};
      };
      return Object.freeze({
        userId,
        isCurrent: current,
        async openSavedAgreement(agreementId) {
          check();
          const agreement = await loadRepresentationDraft(client, userId, agreementId, guards());
          check();
          if (!agreement) throw Error('This saved agreement is unavailable. Refresh your saved documents.');
          return {kind: agreement.documentId ? 'saved_delivery' : 'saved_agreement', requestId: null, agreement};
        },
        async loadSources() {
          check();
          const {catalog,documents} = await catalogWithDocuments();
          check();
          packetOptions = documents;
          sources = catalog.sources.map(row => ({
            ...row
          }));
          return sources.map(row => ({
            ...row
          }));
        },
        createInterview(formCode) {
          check();
          const source = sources.find(row => row.formCode === formCode);
          if (!source) throw Error('Choose an available representation agreement.');
          if (model) {
            if (selection.id === source.id && selection.formCode === formCode) return model;
            throw Error('Close the current agreement before choosing another.');
          }
          selection = {
            ...source
          };
          model = createRepresentationInterviewModel({
            formCode,
            userId,
            packetOptions
          });
          return model;
        },
        async refreshDocumentOptions() {
          check();
          const {documents} = await catalogWithDocuments();
          check();
          packetOptions = documents;
          model?.setPacketOptions(documents || {enabled:false,noticeSource:null,iabs:null});
          return documents;
        },
        async save(answers) {
          check();
          if (!model || !selection) throw Error('Open an available agreement first.');
          if (await deliveryRecovery.read({userId,formCode:selection.formCode,isCurrent:current})) throw Error('Check the existing signing request before starting another agreement.');
          check();
          const result = await recovery.save({
            userId,
            formCode: selection.formCode,
            sourceId: selection.id,
            answers,
            isCurrent: current
          });
          check();
          return result;
        },
        async recover(formCode) {
          check();
          const pendingDelivery = await deliveryRecovery.read({userId,formCode,isCurrent:current});
          check();
          if (pendingDelivery) {
            const agreement = await loadRepresentationDraft(client,userId,pendingDelivery,guards());
            check();
            if (!agreement || agreement.formCode !== formCode) throw Error('The pending signing request could not be confirmed.');
            return {kind:'saved_delivery',requestId:null,agreement};
          }
          const result = await recovery.recover({
            userId,
            formCode,
            isCurrent: current
          });
          check();
          return result;
        },
        async acknowledge({
          formCode,
          requestId
        }) {
          check();
          const result = await recovery.acknowledge({
            userId,
            formCode,
            requestId,
            isCurrent: current
          });
          check();
          return result;
        },
      async acknowledgeVisibleSource({formCode, agreementId, expectedVersion}) {
        check(); const result = await recovery.acknowledgeVisible({userId, formCode, agreementId, expectedVersion, isCurrent: current}); check(); return result;
      },
        createAddressLookup() {
          check();
          if (!addressLookup) addressLookup = addressRuntime?.createAddressLookup?.({
            userId,
            isCurrent: current
          });
          return addressLookup;
        },
        createDocumentReview({agreementId, requestId = null}, preview) {
          check();
          if (requestId !== null && representationDraftId(userId, requestId, (name, namespace) => uuid.v5(name, namespace)) !== agreementId) throw Error('The saved agreement does not match its recovery reference.');
          const review = createRepresentationDocumentReview({userId, agreementId, requestId, isCurrent: current,
            services: {
              loadAgreement: id => loadRepresentationDraft(client, userId, id, guards()),
              loadPdf: input => loadRepresentationPdf(client, userId, input, guards()),
              preview,
              acknowledgeRecovery: input => recovery.acknowledge({userId, ...input, isCurrent: current})
            }});
          reviews.add(review);
          return review;
        },
        createDeliveryReview({agreementId,requestId=null},preview) {
          check();
          if (requestId !== null && representationDraftId(userId,requestId,(name,namespace)=>uuid.v5(name,namespace)) !== agreementId) throw Error('The saved agreement does not match its recovery reference.');
          const review = createRepresentationDeliveryReview({userId,agreementId,requestId,isCurrent:current,services:{
            loadAgreement:id=>loadRepresentationDraft(client,userId,id,guards()),
            loadRecipients:agreement=>loadRepresentationSigningReview(client,userId,agreement,guards()),
            prepare:(agreement,contacts)=>prepareRepresentationDelivery(client,userId,agreement,contacts,guards()),
            loadPdf:(agreement,prepared)=>loadConfirmedRepresentationPdf(client,userId,agreement,prepared,guards()),
            send:(agreement,prepared,more)=>sendRepresentationPacket(client,userId,agreement,prepared,{...guards(more),confirmed:true}),
            prepareRecovery:agreement=>prepareRepresentationRecovery(client,userId,agreement,guards()),
            loadRecoveryPdf:(agreement,prepared)=>loadRepresentationRecoveryPdf(client,userId,agreement,prepared,guards()),
            recoverSend:(agreement,prepared,more)=>recoverRepresentationPacket(client,userId,agreement,prepared,{...guards(more),confirmed:true}),
            checkStatus:id=>checkRepresentationSigningStatus(client,userId,id,guards()),
            loadCompletedPdf:id=>loadRepresentationPdf(client,userId,{agreementId:id,pdfKind:'completed'},guards()),
            acknowledgeCreate:input=>recovery.acknowledge({userId,...input,isCurrent:current}),
            recovery:deliveryRecovery,preview
          }});
          reviews.add(review);return review;
        },
        getSource() {
          check();
          return selection ? {
            ...selection
          } : null;
        },
        dispose() {
          active = false;
          for (const review of reviews) review.dispose();
          reviews.clear();
          model?.dispose();
          model = null;
          selection = null;
          sources = [];
          packetOptions = null;
          addressLookup = undefined;
        }
      });
    }
  });
}
