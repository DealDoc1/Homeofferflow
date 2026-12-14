import {createGooglePlayPlanLookup} from './google-play-plans.mjs';
let lookup;
export async function loadGooglePlayPlanPrices({products,isCurrent}){
 if(!isCurrent())throw Error('Your account changed.');
 // Defer native module initialization until deliberate Android plan discovery.
 if(!lookup){const sdk=await import('expo-iap');lookup=createGooglePlayPlanLookup({sdk});}
 if(!isCurrent())throw Error('Your account changed.');
 return lookup({products,isCurrent});
}
