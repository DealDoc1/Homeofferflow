import {createAmendmentInterviewScreen} from './amendment-interview-screen.mjs';
import {createAmendmentWorkspace} from './amendment-workspace.mjs';
import {createNativeAmendmentRuntime} from './native-amendment-runtime.mjs';
import {createRepresentationDocumentReviewScreen} from '../representation/representation-document-review-screen.mjs';
export function createNativeAmendmentBindings({uuid,...ui}){
 if(!ui.DateInput||!ui.AddressInput||typeof uuid?.v4!=='function'||typeof uuid?.v5!=='function')throw TypeError('Native amendment date/address/UUID bindings are required.');
 const InterviewScreen=createAmendmentInterviewScreen(ui),DocumentReviewScreen=createRepresentationDocumentReviewScreen({...ui,documentNoun:'amendment',editActionLabel:'Edit amendment terms'});
 return Object.freeze({Workspace:createAmendmentWorkspace({...ui,InterviewScreen,DocumentReviewScreen}),createRuntime:options=>createNativeAmendmentRuntime({...options,uuid})});
}
