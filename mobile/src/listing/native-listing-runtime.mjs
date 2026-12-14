import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
import {createStandaloneCreateRecovery} from '../data/standalone-create-recovery.mjs';
import {LISTING_CODES,listingDraftId,copyListingAnswers,loadListingCatalog,loadListingDraft,loadListingPdf,saveListingDraft,updateListingDraft} from '../api/listing-drafts.mjs';
import {createListingInterviewModel,createSavedListingInterviewModel} from './listing-interview-model.mjs';
import {createListingDocumentReview} from './listing-document-review.mjs';
import {createListingDeliveryReview} from './listing-delivery-review.mjs';
import {createStandaloneDeliveryRecovery} from '../data/standalone-delivery-recovery.mjs';
import {loadListingSigningReview,prepareListingSigningReview,loadListingSigningReviewPdf,sendListingPacket,checkListingSigningStatus,prepareListingRecovery,loadListingRecoveryPdf,recoverListingPacket} from '../api/listing-drafts.mjs';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function createNativeListingRuntime({client,secureStore,uuid,addressRuntime,apiOptions={},recoveryTimeoutMs=30000}){
 if(!client?.auth||!secureStore?.getItemAsync||!secureStore?.setItemAsync||!secureStore?.deleteItemAsync||secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY===undefined||typeof uuid?.v4!=='function'||typeof uuid?.v5!=='function')throw TypeError('Native listing auth, device-only storage and UUID adapters are required.');
 const storageOptions={keychainService:'homeofferflow.listing-create-requests',keychainAccessible:secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
 const storage={getItem:key=>secureStore.getItemAsync(key,storageOptions),setItem:(key,value)=>secureStore.setItemAsync(key,value,storageOptions),removeItem:key=>secureStore.deleteItemAsync(key,storageOptions)};
 const deliveryOptions={...storageOptions,keychainService:'homeofferflow.listing-delivery-requests'};
 const deliveryStorage={getItem:key=>secureStore.getItemAsync(key,deliveryOptions),setItem:(key,value)=>secureStore.setItemAsync(key,value,deliveryOptions),removeItem:key=>secureStore.deleteItemAsync(key,deliveryOptions)};
 const deliveryRecovery=createStandaloneDeliveryRecovery({storage:deliveryStorage,formCodes:LISTING_CODES,keyPrefix:'hof.listing-delivery',errorPrefix:'listing'});
 return Object.freeze({createSession({userId,isCurrent}){
  if(typeof userId!=='string'||!UUID.test(userId)||typeof isCurrent!=='function')throw TypeError('A fixed native account context is required.');
  let active=true,sources=[],selection=null,model=null,addressLookup,preparedAgreement=null,editAgreement=null;
  const checked=new Set(),reviews=new Set(),current=()=>active&&isCurrent(),check=()=>{if(!current())throw accountChangedError();};
  const guards=more=>({...apiOptions,...more,isCurrent:()=>current()&&(more?.isCurrent?.()??true)});
  const recovery=createStandaloneCreateRecovery({storage,laneOwner:secureStore,createRequestId:()=>uuid.v4(),identifier:(owner,requestId)=>listingDraftId(owner,requestId,(name,namespace)=>uuid.v5(name,namespace)),fingerprintOf:agreement=>agreement.creationFingerprint,formCodes:LISTING_CODES,keyPrefix:'hof.listing-create',errorPrefix:'listing',timeoutMs:recoveryTimeoutMs,
   saveAgreement:(owner,input,more)=>saveListingDraft(client,owner,input,{...guards(more),uuidV5:(name,namespace)=>uuid.v5(name,namespace)}),
   loadAgreement:(owner,id,more)=>loadListingDraft(client,owner,id,guards(more))});
  return Object.freeze({userId,isCurrent:current,
   async loadSources(){check();const rows=await loadListingCatalog(client,userId,guards());check();sources=rows.map(row=>({...row}));return sources.map(row=>({...row}));},
   createInterview(formCode){
    check();const source=sources.find(row=>row.formCode===formCode);
    if(!source||!checked.has(formCode))throw Error('Choose an available listing and check its last save first.');
    if(preparedAgreement)throw Error('Review the existing saved listing before preparing another.');
    if(model){if(selection.formCode===formCode&&selection.id===source.id&&selection.revision===source.revision)return model;throw Error('Close this listing before choosing another.');}
    selection={...source};model=createListingInterviewModel({formCode,userId});return model;
   },
   async save(answers){
    check();if(!model||!selection||preparedAgreement)throw Error('Open an available unsaved listing first.');
    const snapshot=copyListingAnswers(selection.formCode,answers);
    if(await deliveryRecovery.read({userId,formCode:selection.formCode,isCurrent:current}))throw Error('Check the existing signing request before starting another listing.');check();
    if(editAgreement){const agreement=await updateListingDraft(client,userId,editAgreement,snapshot,guards());check();preparedAgreement=agreement;editAgreement=null;return {kind:'saved_agreement',requestId:null,agreement};}
    const result=await recovery.save({userId,formCode:selection.formCode,sourceId:selection.id,sourceRevision:selection.revision,answers:snapshot,isCurrent:current});check();preparedAgreement=result.agreement;return result;
   },
   async recover(formCode){
    if(editAgreement){check();const agreement=await loadListingDraft(client,userId,editAgreement.id,guards());check();if(!agreement||agreement.formCode!==formCode)throw Error('The existing edited listing could not be checked.');return {kind:agreement.documentId?'saved_delivery':'saved_agreement',requestId:null,agreement,reviewSavedTerms:true};}
    check();const pending=await deliveryRecovery.read({userId,formCode,isCurrent:current});check();
    if(pending){const agreement=await loadListingDraft(client,userId,pending,guards());check();if(!agreement||agreement.formCode!==formCode)throw Error('The pending listing request could not be confirmed.');preparedAgreement=agreement;checked.delete(formCode);return {kind:'saved_delivery',requestId:null,agreement};}
    const result=await recovery.recover({userId,formCode,isCurrent:current});check();
    if(['none','not_found'].includes(result.kind))checked.add(formCode);else if(result.kind==='saved_agreement'){preparedAgreement=result.agreement;checked.delete(formCode);}
    return result;
   },
   async openSavedAgreement(agreementId){check();const agreement=await loadListingDraft(client,userId,agreementId,guards());check();if(!agreement)throw Error('This saved listing is unavailable. Refresh your saved documents.');const pending=await deliveryRecovery.read({userId,formCode:agreement.formCode,isCurrent:current});check();return {kind:agreement.documentId||pending===agreementId?'saved_delivery':'saved_agreement',requestId:null,agreement};},
   async openEditAgreement(agreementId){
    check();const agreement=await loadListingDraft(client,userId,agreementId,guards());check();if(!agreement?.canEdit||agreement.documentId)throw Error('This saved listing cannot be edited. Check signing status.');
    if(await deliveryRecovery.read({userId,formCode:agreement.formCode,isCurrent:current}))throw Error('Check the existing signing request before editing.');check();
    const available=await loadListingCatalog(client,userId,guards());check();const source=available.find(row=>row.formCode===agreement.formCode&&row.id===agreement.sourceId&&row.revision===agreement.sourceRevision);if(!source)throw Error('The saved listing source changed.');
    const next=createSavedListingInterviewModel({agreement,userId});model?.dispose();model=next;selection={...source};editAgreement=agreement;preparedAgreement=null;
    return {model,source:{...source},agreementId:agreement.id,addressLookup:this.createAddressLookup()};
   },
   createDocumentReview({agreementId,requestId=null},preview){
    check();if(requestId!==null&&listingDraftId(userId,requestId,(name,namespace)=>uuid.v5(name,namespace))!==agreementId)throw Error('The saved listing does not match its recovery reference.');
    const review=createListingDocumentReview({userId,agreementId,requestId,isCurrent:current,services:{loadAgreement:id=>loadListingDraft(client,userId,id,guards()),loadPdf:input=>loadListingPdf(client,userId,input,guards()),preview,acknowledgeRecovery:input=>recovery.acknowledge({userId,...input,expectedVersion:review.getSnapshot().agreement?.version,isCurrent:current})}});
    reviews.add(review);return review;
   },
   createDeliveryReview({agreementId,requestId=null},preview){
    check();if(requestId!==null&&listingDraftId(userId,requestId,(name,namespace)=>uuid.v5(name,namespace))!==agreementId)throw Error('The saved listing does not match its recovery reference.');
    const review=createListingDeliveryReview({userId,agreementId,requestId,isCurrent:current,services:{
     loadAgreement:id=>loadListingDraft(client,userId,id,guards()),loadRecipients:agreement=>loadListingSigningReview(client,userId,agreement,guards()),
     prepare:(agreement,contacts)=>prepareListingSigningReview(client,userId,agreement,contacts,guards()),loadPdf:(agreement,prepared)=>loadListingSigningReviewPdf(client,userId,agreement,prepared,guards()),
     send:(agreement,prepared,more)=>sendListingPacket(client,userId,agreement,prepared,{...guards(more),confirmed:true}),
     checkStatus:id=>checkListingSigningStatus(client,userId,id,guards()),loadCompletedPdf:id=>loadListingPdf(client,userId,{agreementId:id,pdfKind:'completed'},guards()),
     prepareRecovery:agreement=>prepareListingRecovery(client,userId,agreement,guards()),loadRecoveryPdf:(agreement,prepared)=>loadListingRecoveryPdf(client,userId,agreement,prepared,guards()),
     recoverSend:(agreement,prepared,more)=>recoverListingPacket(client,userId,agreement,prepared,{...guards(more),confirmed:true}),
     acknowledgeCreate:input=>recovery.acknowledge({userId,...input,expectedVersion:review.getSnapshot().agreement?.version,isCurrent:current}),recovery:deliveryRecovery,preview
    }});reviews.add(review);return review;
   },
      async acknowledgeVisibleSource({formCode, agreementId, expectedVersion}) {
        check(); const result = await recovery.acknowledgeVisible({userId, formCode, agreementId, expectedVersion, isCurrent: current}); check(); return result;
      },
   createAddressLookup(){check();if(!addressLookup)addressLookup=addressRuntime?.createAddressLookup?.({userId,isCurrent:current});return addressLookup;},
   getSource(){check();return selection?{...selection}:null;},
   // Save/recovery/close retain the request; only bound visible PDF review clears it.
   dispose(){active=false;for(const review of reviews)review.dispose();reviews.clear();model?.dispose();model=null;selection=null;sources=[];preparedAgreement=null;editAgreement=null;checked.clear();addressLookup=undefined;}
  });
 }});
}
