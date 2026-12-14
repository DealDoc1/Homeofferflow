import {WEB_LISTING_FORMS} from './web-listing-questions.generated.mjs';
import {createStandaloneWorkspace} from '../data/standalone-workspace.mjs';
export function createListingWorkspace(options){
 return createStandaloneWorkspace({...options,allowSavedEditing:true,forms:WEB_LISTING_FORMS,workspaceTitle:'Listing agreement',serverVersionCode:'listing_server_version',interviewSaveProp:'onPrepare',interviewSavedProp:'onPrepared',interviewOwnsDiscard:true,introduction:'Choose a sale or lease listing. Enter the agreed terms, then review the packet and signing contacts before sending. Printing does not request signatures.'});
}
