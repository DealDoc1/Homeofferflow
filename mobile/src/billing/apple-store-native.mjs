import {createAppleStorePlanLookup} from './apple-store-plans.mjs';
let lookup;
export async function loadAppleStorePlanPrices({products,isCurrent}){
 if(!isCurrent())throw Error('Your account changed.');
 if(!lookup){const sdk=await import('expo-iap');lookup=createAppleStorePlanLookup({sdk});}
 if(!isCurrent())throw Error('Your account changed.');
 return lookup({products,isCurrent});
}
