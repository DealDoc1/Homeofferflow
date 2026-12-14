import {createAmendmentDeliveryScreen} from './amendment-delivery-screen.mjs';
import {createAmendmentSigningReviewScreen} from './amendment-signing-review-screen.mjs';
import {WEB_AMENDMENT} from './web-amendment-questions.generated.mjs';
import {createStandaloneWorkspace} from '../data/standalone-workspace.mjs';
export function createAmendmentWorkspace(options){
 return createStandaloneWorkspace({...options,DeliveryReviewScreen:options.DeliveryReviewScreen||createAmendmentDeliveryScreen(options),SigningReviewScreen:options.SigningReviewScreen||createAmendmentSigningReviewScreen(options),forms:{'TREC-39-11':WEB_AMENDMENT},workspaceTitle:'Contract amendment',allowSavedEditing:true,recoverPendingDelivery:true,savedEditNoun:'amendment',
  serverVersionCode:'standalone_server_version',interviewSaveProp:'onSave',interviewSavedProp:'onSaved',interviewOwnsDiscard:true,
  introduction:'Select only the changes the parties have agreed to consider. Review the saved amendment before requesting signatures.'});
}
