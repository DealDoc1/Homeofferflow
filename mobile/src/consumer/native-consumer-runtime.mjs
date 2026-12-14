import {createAmendmentDeliveryReview} from '../amendment/amendment-delivery-review.mjs';
import {createStandaloneDeliveryRecovery} from '../data/standalone-delivery-recovery.mjs';
import {sendAmendmentPacket,checkAmendmentSigningStatus,prepareAmendmentRecovery,loadAmendmentRecoveryPdf,recoverAmendmentPacket} from '../api/amendment-delivery.mjs';
import {createAmendmentSigningReview} from '../amendment/amendment-signing-review.mjs';
import {loadAmendmentSigningRecipients,prepareAmendmentSigningReview,loadConfirmedAmendmentSigningPdf} from '../api/amendment-signing-review.mjs';
import {createAmendmentInterviewModel} from '../amendment/amendment-interview-model.mjs';
import {createSavedAmendmentInterviewModel} from '../amendment/amendment-draft-answers.mjs';
import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
import {createStandaloneCreateRecovery} from '../data/standalone-create-recovery.mjs';
import {standaloneDraftId} from '../data/standalone-draft-id.mjs';
import {STANDALONE_FORM_CODES, copyStandaloneAnswers, loadStandaloneCatalog, loadStandaloneDraft, saveStandaloneDraft, updateStandaloneDraft} from '../api/standalone-form-drafts.mjs';
import {downloadPreparedDocumentPdf,MAX_PREPARED_DOCUMENT_PDF_BYTES} from '../api/prepared-documents.mjs';
import {createStandaloneDocumentReview} from '../data/standalone-document-review.mjs';
import {createConsumerInterviewModel,createSavedConsumerInterviewModel} from './consumer-interview-model.mjs';
const stores = new WeakMap();
const valid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) && value !== '00000000-0000-0000-0000-000000000000';
export function createNativeConsumerRuntime({client, secureStore, uuid, addressRuntime, apiOptions = {}, timeoutMs = 30000, deliveryTimeoutMs = 150000, amendmentDrafts = false}) {
  if (!client?.auth || !secureStore?.getItemAsync || !secureStore?.setItemAsync || !secureStore?.deleteItemAsync
      || secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY === undefined || typeof uuid?.v4 !== 'function' || typeof uuid?.v5 !== 'function') throw TypeError('Native consumer auth, device-only storage and UUID adapters are required.');
  if(typeof amendmentDrafts!=='boolean')throw TypeError('Choose a fixed document runtime.');
  const formCodes=amendmentDrafts?Object.freeze(['TREC-39-11']):STANDALONE_FORM_CODES;
  const namespace=amendmentDrafts?'amendment':'consumer';
  const createModel=amendmentDrafts?createAmendmentInterviewModel:createConsumerInterviewModel;
  const createSavedModel=amendmentDrafts?createSavedAmendmentInterviewModel:createSavedConsumerInterviewModel;
  if (!stores.has(secureStore)) stores.set(secureStore,new Map());
  const adapters=stores.get(secureStore);
  if(!adapters.has(namespace)){
    const options = {keychainService: `homeofferflow.${namespace}-create-requests`, keychainAccessible: secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
    adapters.set(namespace, {getItem: key => secureStore.getItemAsync(key, options), setItem: (key, value) => secureStore.setItemAsync(key, value, options), removeItem: key => secureStore.deleteItemAsync(key, options)});
  }
  const storage = adapters.get(namespace);
  let deliveryRecovery;
  if(amendmentDrafts){
    // Cache the adapter across runtime wrappers so stalled device I/O keeps
    // the same recovery lane. Only agreement UUIDs enter this namespace.
    if(!adapters.has('amendment-delivery')){
      const options={keychainService:'homeofferflow.amendment-delivery-requests',keychainAccessible:secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
      adapters.set('amendment-delivery',{getItem:key=>secureStore.getItemAsync(key,options),setItem:(key,value)=>secureStore.setItemAsync(key,value,options),removeItem:key=>secureStore.deleteItemAsync(key,options)});
    }
    deliveryRecovery=createStandaloneDeliveryRecovery({storage:adapters.get('amendment-delivery'),formCodes:['TREC-39-11'],keyPrefix:'hof.amendment-delivery',errorPrefix:'amendment',timeoutMs:deliveryTimeoutMs});
  }

  return Object.freeze({createSession({userId, isCurrent}) {
    if (!valid(userId) || typeof isCurrent !== 'function') throw TypeError('A fixed native account context is required.');
    let active = true, sources = [], selection = null, model = null, prepared = null, editAgreement = null, addressLookup;
    const reviews=new Set();
    const checked = new Set(), current = () => active && isCurrent(), check = () => {if (!current()) throw accountChangedError();};
    const guards = more => ({...apiOptions, ...more, isCurrent: () => current() && (more?.isCurrent?.() ?? true)});
    const catalog=()=>loadStandaloneCatalog(client,userId,guards(amendmentDrafts?{includeAmendmentDrafts:true}:{}));
    const recovery = createStandaloneCreateRecovery({storage,laneOwner:secureStore, timeoutMs, createRequestId: () => uuid.v4(),
      identifier: (owner, reference) => standaloneDraftId(owner, reference, (name, namespace) => uuid.v5(name, namespace)),
      fingerprintOf: agreement => agreement.creationFingerprint, formCodes, keyPrefix: `hof.${namespace}-create`, errorPrefix: 'standalone',
      saveAgreement: (owner, input, more) => saveStandaloneDraft(client, owner, input, {...guards(more), uuidV5: (name, namespace) => uuid.v5(name, namespace)}),
      loadAgreement: (owner, id, more) => loadStandaloneDraft(client, owner, id, guards(more))});
    return Object.freeze({userId, isCurrent: current,
      async loadSources() {check(); const rows = await catalog(); check(); sources = rows.filter(row=>formCodes.includes(row.formCode)).map(row => ({...row})); return sources.map(row => ({...row}));},
      async recover(formCode) {
        check(); if(editAgreement){const agreement=await loadStandaloneDraft(client,userId,editAgreement.id,guards());check();if(!agreement||agreement.formCode!==formCode)throw Error('The edited document could not be checked.');return {kind:agreement.documentId||agreement.deliveryReserved?'saved_delivery':'saved_agreement',requestId:null,agreement};}
        if(amendmentDrafts){const pending=await this.recoverPendingDelivery();check();if(pending.kind==='saved_delivery')return pending;}
        const result = await recovery.recover({userId, formCode, isCurrent: current}); check();
        if (result.kind === 'saved_agreement') {
          prepared = result.agreement; checked.delete(formCode);
          return {...result, kind: prepared.documentId || prepared.deliveryReserved ? 'saved_delivery' : 'saved_agreement'};
        }
        if (['none', 'not_found'].includes(result.kind)) checked.add(formCode);
        return result;
      },
      createInterview(formCode) {
        check(); const source = sources.find(row => row.formCode === formCode);
        if (!source || !checked.has(formCode) || prepared) throw Error('Choose an available form and check the previous save first.');
        if (model) {if (selection.id === source.id && selection.revision === source.revision && selection.formCode === formCode) return model; throw Error('Close this form before choosing another.');}
        selection = {...source}; model = createModel({userId, formCode}); return model;
      },
      async save(answers) {
        check(); if (!model || !selection || prepared) throw Error('Open an available unsaved form first.');
        const snapshot = copyStandaloneAnswers(selection.formCode, answers);
        if(editAgreement){const agreement=await updateStandaloneDraft(client,userId,editAgreement,snapshot,guards());check();prepared=agreement;editAgreement=null;return {kind:'saved_agreement',requestId:null,agreement};}
        if(amendmentDrafts&&await deliveryRecovery.read({userId,formCode:selection.formCode,isCurrent:current})){check();throw Error('Check the existing amendment signing request before starting another.');}
        const result = await recovery.save({userId, formCode: selection.formCode, sourceId: selection.id, sourceRevision: selection.revision, answers: snapshot, isCurrent: current}); check();
        prepared = result.agreement; return result;
      },
      async openSavedAgreement(id) {check(); const agreement = await loadStandaloneDraft(client, userId, id, guards()); check();
        if (!agreement||!formCodes.includes(agreement.formCode)) throw Error('This saved document is unavailable in this workspace.');
        return {kind: agreement.documentId || agreement.deliveryReserved ? 'saved_delivery' : 'saved_agreement', requestId: null, agreement};},
      async openEditAgreement(id){
        check();const agreement=await loadStandaloneDraft(client,userId,id,guards());check();if(!agreement?.canEdit||!formCodes.includes(agreement.formCode))throw Error('This document cannot be edited. Check signing status.');
        const available=await catalog();check();const source=available.find(row=>row.id===agreement.sourceId&&row.formCode===agreement.formCode&&row.revision===agreement.sourceRevision);if(!source)throw Error('The saved source changed.');
        const next=createSavedModel({agreement,userId});model?.dispose();model=next;selection={...source};editAgreement=agreement;prepared=null;
        return {model,source:{...source},agreementId:id,addressLookup:this.createAddressLookup()};
      },
      createDocumentReview({agreementId,requestId=null},preview){
        check();if(requestId!==null&&standaloneDraftId(userId,requestId,(name,namespace)=>uuid.v5(name,namespace))!==agreementId)throw Error('The saved document does not match its recovery reference.');
        const review=createStandaloneDocumentReview({userId,agreementId,requestId,isCurrent:current,formCodes,maxClientNames:4,maxPdfBytes:MAX_PREPARED_DOCUMENT_PDF_BYTES,services:{
          loadAgreement:id=>loadStandaloneDraft(client,userId,id,guards()),loadPdf:input=>downloadPreparedDocumentPdf(client,userId,{id:input.agreementId,pdfKind:input.pdfKind},guards()),preview,
          acknowledgeRecovery:input=>recovery.acknowledge({userId,...input,expectedVersion:review.getSnapshot().agreement?.version,isCurrent:current})}});
        reviews.add(review);return review;
      },
      ...(amendmentDrafts?{async recoverPendingDelivery(){
        check();const id=await deliveryRecovery.read({userId,formCode:'TREC-39-11',isCurrent:current});check();
        if(id===null)return{kind:'none'};
        const agreement=await loadStandaloneDraft(client,userId,id,guards());check();
        if(!agreement||agreement.formCode!=='TREC-39-11')throw Error('The pending amendment signing request could not be confirmed. Keep its saved reference.');
        return{kind:'saved_delivery',requestId:null,agreement};
      },createDeliveryReview({agreementId,requestId=null},preview){
        check();if(requestId!==null&&standaloneDraftId(userId,requestId,(name,namespace)=>uuid.v5(name,namespace))!==agreementId)throw Error('The amendment does not match its saved reference.');
        const review=createAmendmentDeliveryReview({userId,agreementId,requestId,isCurrent:current,services:{
          loadAgreement:id=>loadStandaloneDraft(client,userId,id,guards()),
          loadRecipients:agreement=>loadAmendmentSigningRecipients(client,userId,agreement,guards()),
          prepare:(agreement,contacts)=>prepareAmendmentSigningReview(client,userId,agreement,contacts.clientEmails,guards()),
          loadPdf:(agreement,proof)=>loadConfirmedAmendmentSigningPdf(client,userId,agreement,proof,guards()),
          send:(agreement,proof,more)=>sendAmendmentPacket(client,userId,agreement,proof,{...guards(more),confirmed:true}),
          checkStatus:id=>checkAmendmentSigningStatus(client,userId,id,guards()),
          prepareRecovery:agreement=>prepareAmendmentRecovery(client,userId,agreement,guards()),
          loadRecoveryPdf:(agreement,proof)=>loadAmendmentRecoveryPdf(client,userId,agreement,proof,guards()),
          recoverSend:(agreement,proof,more)=>recoverAmendmentPacket(client,userId,agreement,proof,{...guards(more),confirmed:true}),
          loadCompletedPdf:id=>downloadPreparedDocumentPdf(client,userId,{id,pdfKind:'completed'},guards()),preview,recovery:deliveryRecovery,
          acknowledgeCreate:input=>recovery.acknowledge({userId,...input,expectedVersion:review.getSnapshot().agreement?.version,isCurrent:current})
        }});reviews.add(review);return review;
      },createSigningReview({agreementId,requestId=null},preview){
        check();if(requestId!==null&&standaloneDraftId(userId,requestId,(name,namespace)=>uuid.v5(name,namespace))!==agreementId)throw Error('The amendment does not match its saved reference.');
        const review=createAmendmentSigningReview({userId,agreementId,requestId,isCurrent:current,services:{
          loadAgreement:(id,more)=>loadStandaloneDraft(client,userId,id,guards(more)),
          loadRecipients:(agreement,more)=>loadAmendmentSigningRecipients(client,userId,agreement,guards(more)),
          prepare:(agreement,emails,more)=>prepareAmendmentSigningReview(client,userId,agreement,emails,guards(more)),
          loadPdf:(agreement,proof,more)=>loadConfirmedAmendmentSigningPdf(client,userId,agreement,proof,guards(more)),preview,
          acknowledgeRecovery:input=>recovery.acknowledge({userId,...input,isCurrent:current})
        }});reviews.add(review);return review;
      }}:{}),
      async acknowledgeVisibleSource({formCode, agreementId, expectedVersion}) {
        check(); const result = await recovery.acknowledgeVisible({userId, formCode, agreementId, expectedVersion, isCurrent: current}); check(); return result;
      },
      getSource() {check(); return selection ? {...selection} : null;},
      createAddressLookup() {check(); if (!addressLookup) addressLookup = addressRuntime?.createAddressLookup?.({userId, isCurrent: current}); return addressLookup;},
      // PDF/packet review must own future acknowledgement and signing. Keeping
      // the device UUID here prevents a second create after an interrupted save.
      dispose() {active = false; for(const review of reviews)review.dispose();reviews.clear();editAgreement=null;model?.dispose(); model = null; selection = null; prepared = null; sources = []; checked.clear(); addressLookup = undefined;},
    });
  }});
}
