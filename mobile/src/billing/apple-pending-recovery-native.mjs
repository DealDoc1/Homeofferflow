import {confirmAppleQueueReceipt} from '../api/apple-queue-confirmation.mjs';
import {Platform} from 'react-native';
import {createApplePendingRecovery} from './apple-pending-recovery.mjs';
import {loadApplePendingPurchase} from '../api/apple-pending-purchase.mjs';
import {confirmApplePurchase} from '../api/apple-purchase-confirmation.mjs';
// Explicit recovery factory. No purchase or restore capability activation.
export async function createNativeApplePendingRecovery({client,userId,refresh,isCurrent,capabilities}){
 if(Platform.OS!=='ios'||typeof isCurrent!=='function'||!isCurrent())throw Error('Your account changed.');
 const queue=capabilities?.appleQueueRecoveryAvailable===true&&capabilities.appleQueueContextVersion===2&&capabilities.appleQueueConfirmationVersion===1;
 if(capabilities?.appleQueueRecoveryAvailable===true&&!queue)throw Error('This recovery version is unavailable.');
 const sdk=await import('expo-iap');if(!isCurrent())throw Error('Your account changed.');
 return createApplePendingRecovery({sdk,userId,refresh,isCurrent,contextVersion:queue?2:1,
  loadContext:options=>loadApplePendingPurchase(client,userId,{...options,version:queue?2:1}),
  confirm:options=>confirmApplePurchase(client,userId,options),
  confirmQueue:options=>confirmAppleQueueReceipt(client,userId,options)});
}
