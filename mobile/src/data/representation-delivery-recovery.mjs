import {REPRESENTATION_CODES} from '../api/representation-drafts.mjs';
import {createStandaloneDeliveryRecovery} from './standalone-delivery-recovery.mjs';
export function createRepresentationDeliveryRecovery(options){
 return createStandaloneDeliveryRecovery({...options,formCodes:REPRESENTATION_CODES,keyPrefix:'hof.representation-delivery',errorPrefix:'representation'});
}
