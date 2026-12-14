import {Platform} from 'react-native';
import {createAppleStorePurchaseSession} from './apple-store-purchase.mjs';
import {loadNativePurchaseEligibility} from '../api/native-purchase-eligibility.mjs';
import {startApplePurchase} from '../api/apple-purchase-start.mjs';
import {confirmApplePurchase} from '../api/apple-purchase-confirmation.mjs';

// Deliberate factory only. Not mounted or released by this local checkpoint.
export async function createNativeApplePurchaseSession({client,userId,refresh,isCurrent}){
 if(Platform.OS!=='ios'||typeof isCurrent!=='function'||!isCurrent())throw Error('Your account changed.');
 const sdk=await import('expo-iap');
 if(!isCurrent())throw Error('Your account changed.');
 const version=/^(\d+)(?:\.(\d+))?/.exec(String(Platform.Version));
 const supportsBillingPlans=!!version&&(Number(version[1])>26||Number(version[1])===26&&Number(version[2]||0)>=4);
 return createAppleStorePurchaseSession({sdk,userId,refresh,isCurrent,supportsBillingPlans,
  loadOptions:options=>loadNativePurchaseEligibility(client,userId,'apple',options),
  start:options=>startApplePurchase(client,userId,options),
  confirm:options=>confirmApplePurchase(client,userId,options)});
}
