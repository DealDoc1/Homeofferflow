import {WEB_CONSUMER_FORMS} from './web-consumer-questions.generated.mjs';
import {createStandaloneWorkspace} from '../data/standalone-workspace.mjs';
export function createConsumerWorkspace(options) {
  return createStandaloneWorkspace({...options, forms: WEB_CONSUMER_FORMS, workspaceTitle: 'Guided documents',allowSavedEditing:true,savedEditNoun:'document',
    serverVersionCode: 'standalone_server_version', interviewSaveProp: 'onSave', interviewSavedProp: 'onSaved', interviewOwnsDiscard: true,
    introduction: 'Choose the document for this engagement. Complete the confirmed information and acknowledgements, then review the saved document before requesting signatures.'});
}
