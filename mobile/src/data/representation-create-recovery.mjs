import {representationDraftId,REPRESENTATION_CODES} from '../api/representation-drafts.mjs';
import {createStandaloneCreateRecovery} from './standalone-create-recovery.mjs';
// Existing representation keys, error codes and exported API remain stable.
export function createRepresentationCreateRecovery({uuidV5,...options}){
 if(typeof uuidV5!=='function')throw TypeError('Complete representation recovery adapters are required.');
 return createStandaloneCreateRecovery({...options,identifier:(userId,requestId)=>representationDraftId(userId,requestId,uuidV5),fingerprintOf:agreement=>agreement.answers?._hof_creation_fingerprint_v1,formCodes:REPRESENTATION_CODES,keyPrefix:'hof.representation-create',errorPrefix:'representation'});
}
