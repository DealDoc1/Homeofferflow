import {WEB_REPRESENTATION_FORMS} from './web-representation-questions.generated.mjs';
import {createStandaloneWorkspace} from '../data/standalone-workspace.mjs';
export function createRepresentationWorkspace(options){
 return createStandaloneWorkspace({...options,forms:WEB_REPRESENTATION_FORMS,workspaceTitle:'Representation agreement',serverVersionCode:'representation_server_version',interviewSaveProp:'onSave',interviewSavedProp:'onSaved',refreshDocuments:true,introduction:'Choose the agreement that matches your client engagement. Enter the agreed terms, then review the saved PDF before sending.'});
}
