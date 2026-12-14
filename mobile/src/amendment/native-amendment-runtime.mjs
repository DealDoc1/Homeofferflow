import {createNativeConsumerRuntime} from '../consumer/native-consumer-runtime.mjs';
// Internal amendment-only session. Draft capability is not customer release
// authority; the app picker/root route must remain gated independently.
export function createNativeAmendmentRuntime(options){
 return createNativeConsumerRuntime({...options,amendmentDrafts:true});
}
