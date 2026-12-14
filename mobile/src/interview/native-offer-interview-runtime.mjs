import {listSavedDisclosures,previewReviewedDisclosure,previewSignedDisclosure} from '../api/saved-disclosures.mjs';
import {createSavedDisclosureChoice} from './saved-disclosure-choice.mjs';
import {recoverOfferPacket} from '../api/packet-recovery.mjs';
import {prepareOfferPacket} from '../api/packet-preparation.mjs';
import {loadPacketManifest,sendPreparedOfferPacket} from '../api/packet-review.mjs';
import {createOfferPacketReview} from './offer-packet-review.mjs';
import {getAddressLookupAvailability,loadAddressSuggestions,loadAddressDetails} from '../api/address-lookup.mjs';
import {loadFullOfferInterview,saveFullOfferInterview} from '../api/full-offer-drafts.mjs';
import {createOfferInterviewSession} from './offer-interview-session.mjs';

// Instantiate once per native app runtime so every remount shares its secure
// storage adapter and outstanding storage-operation lanes. No auth tokens or
// client answers are written by this adapter.
export function createNativeOfferInterviewRuntime({client,secureStore,createRequestId,documentPicker,attachmentPreview,packetPreview}){
  if(!client?.auth||!secureStore?.getItemAsync||!secureStore?.setItemAsync||!secureStore?.deleteItemAsync||secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY===undefined||typeof createRequestId!=='function')throw new TypeError('Native offer storage and API adapters are required.');
  const options={keychainService:'homeofferflow.offer-create-requests',keychainAccessible:secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
  const storage={getItem:key=>secureStore.getItemAsync(key,options),setItem:(key,value)=>secureStore.setItemAsync(key,value,options),removeItem:key=>secureStore.deleteItemAsync(key,options)};
  return {
    async clearDocumentCaches(){
      const results=await Promise.allSettled([attachmentPreview?.clear?.(),packetPreview?.clear?.()]);
      return results.every(result=>result.status==='fulfilled'&&result.value===true);
    },
    createDisclosureChoice({userId,input,onComplete,isCurrent=()=>true}){
      return createSavedDisclosureChoice({userId,input,isCurrent,services:{
        list:property=>listSavedDisclosures(client,userId,property,{isCurrent}),
        reviewed:body=>previewReviewedDisclosure(client,userId,body,{isCurrent}),
        signed:body=>previewSignedDisclosure(client,userId,body,{isCurrent}),
        preview:options=>packetPreview.open({...options,isCurrent:()=>isCurrent()&&options.isCurrent()}),
        save:body=>saveFullOfferInterview(client,userId,body,{isCurrent}),finish:onComplete
      }});
    },
    createPacketReview({userId,input,iabs,isCurrent=()=>true,resume=false}){
      if(typeof packetPreview?.open!=='function')throw new TypeError('A native packet PDF viewer is required.');
      return createOfferPacketReview({input,iabs,isCurrent,resume,services:{
        prepare:body=>prepareOfferPacket(client,userId,body,{isCurrent}),
        manifest:body=>loadPacketManifest(client,userId,body,{isCurrent}),
        send:body=>sendPreparedOfferPacket(client,userId,body,{isCurrent}),
        recover:()=>recoverOfferPacket(client,userId,input.offerId,{isCurrent}),
        preview:options=>packetPreview.open({...options,isCurrent:()=>isCurrent()&&options.isCurrent()})
      }});
    },
    createDocumentPreview({isCurrent=()=>true}={}){
      if(typeof attachmentPreview?.open!=='function')return undefined;
      return (document,options={})=>attachmentPreview.open({bytes:document.bytes,isCurrent:()=>isCurrent()&&(options.isCurrent?.()??true)});
    },
    createDocumentChooser({isCurrent=()=>true}={}){
      if(typeof documentPicker?.choose!=='function')return undefined;
      return (field,options={})=>documentPicker.choose({fieldId:field.id,isCurrent:()=>isCurrent()&&(options.isCurrent?.()??true)});
    },
    createAddressLookup({userId,isCurrent=()=>true}){
      const guards=options=>({...options,isCurrent:()=>isCurrent()&&(options?.isCurrent?.()??true)});
      return {isCurrent,available:options=>getAddressLookupAvailability(client,userId,guards(options)),
        suggest:(input,token,options)=>loadAddressSuggestions(client,userId,input,token,guards(options)),
        details:(placeId,token,options)=>loadAddressDetails(client,userId,placeId,token,guards(options)),
        createSessionToken:createRequestId};
    },
    createSession(context){
      return createOfferInterviewSession({...context,storage,createRequestId,
        loadOffer:(userId,offerId,guards)=>loadFullOfferInterview(client,userId,offerId,guards),
        saveOffer:(userId,body,guards)=>saveFullOfferInterview(client,userId,body,guards)});
    }
  };
}
