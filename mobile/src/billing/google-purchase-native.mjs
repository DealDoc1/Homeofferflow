import {createGooglePlayPurchaseSession} from './google-play-purchase.mjs';
import {loadNativePurchaseEligibility} from '../api/native-purchase-eligibility.mjs';
import {startGooglePurchase} from '../api/google-purchase-start.mjs';
import {confirmGooglePurchase} from '../api/google-purchase-confirmation.mjs';

// Deliberate factory only, not imported/mounted by Profile. Backend release and
// provider/device acceptance must precede exposing purchase controls.
export async function createNativeGooglePurchaseSession({client,userId,refresh,isCurrent}){
 if(typeof isCurrent!=='function'||!isCurrent())throw Error('Your account changed.');
 const sdk=await import('expo-iap');
 if(!isCurrent())throw Error('Your account changed.');
 return createGooglePlayPurchaseSession({sdk,userId,refresh,isCurrent,
  loadOptions:options=>loadNativePurchaseEligibility(client,userId,'google',{...options,version:2}),
  start:options=>startGooglePurchase(client,userId,options),
  confirm:options=>confirmGooglePurchase(client,userId,options)});
}
