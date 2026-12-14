import {createOfferAttachments} from './offer-attachments.mjs';
import { createWebOfferRules } from './web-offer-rules.generated.mjs';
import { createOfferControlStore } from './offer-control-store.mjs';

export function createOfferInterviewModel({role='agent',answers={},offerData=null,profileDefaults=null}={}) {
  if(!['agent','investor','homebuyer'].includes(role))throw new Error('Choose a supported offer workflow.');
  const attachments=createOfferAttachments({savedNames:offerData?.uploadedDocNames||[]});
  const controls=createOfferControlStore(),state={step:0,data:{...(offerData||{}),userType:role}};
  const rules=createWebOfferRules({state,document:controls.document,window:{setTimeout:callback=>callback()},showFieldRecommendation:controls.recommend,hofAuth:profileDefaults||{}});
  const steps=rules.getCurrentSteps(),names=rules.getCurrentStepNames();
  const refresh=()=>{
    rules.applyAudienceWorkflow();rules.restoreConditionalSections();rules.updateSurveyExistingDetails();rules.syncFinancingFieldsFromPrice();
    // The website also performs a second calculator pass after syncing its
    // editable rate/term fields. Settle locally without requiring another tap.
    rules.updatePaymentCalculator();rules.updatePaymentCalculator();
    const ack=controls.document.getElementById('uploadedDisclosureAckRow');if(ack)ack.style.display=attachments.snapshot().acknowledgementRequired?'flex':'none';
  };
  if(offerData)rules.applyOfferDataToFields(offerData);
  for(const [key,value] of Object.entries(answers))controls.setAnswer(key,value);
  if(profileDefaults)rules.applyProfileDefaultsToWizard(false);
  refresh();
  const collect=()=>{
    for(let index=0;index<steps.length;index++){state.step=index;rules.collectData();}
    state.data.uploadedDocNames=attachments.snapshot().names;delete state.data.uploadedDisclosureDocs;delete state.data.uploadedDocs;
    return JSON.parse(JSON.stringify(state.data));
  };
  const attachmentChange=()=>{controls.setAnswer('uploadedDisclosureAck',false);state.data.uploadedDocNames=attachments.snapshot().names;refresh();};
  return {
    attachments:()=>attachments.snapshot(),
    addAttachments:(files,options)=>{const result=attachments.add(files,options);if(result.added)attachmentChange();return result;},
    setAttachmentType:(id,type)=>{attachments.setType(id,type);attachmentChange();},
    moveAttachment:(id,direction)=>{if(attachments.move(id,direction))attachmentChange();},
    removeAttachment:id=>{attachments.remove(id);attachmentChange();},
    removeMissingAttachments:()=>{attachments.removeMissing();attachmentChange();},
    attachmentBytes:attachments.bytes,
    packetAttachments:()=>attachments.packet({acknowledged:controls.getAnswers().uploadedDisclosureAck===true}),
    dispose:()=>attachments.dispose(),
    steps:steps.map((id,index)=>({id,title:names[index]})),
    setAnswer:(key,value)=>{controls.setAnswer(key,value);if(['agentNameQuick','agentLicenseQuick','agentEmailQuick','agentPhoneQuick','agentBrokerageQuick','agentBrokerLicenseQuick'].includes(key))rules.syncAgentQuickFields();refresh();},
    setAddressSelection:(fieldId,selection)=>{
      if(!['propAddress','buyerMailAddr','escrowAddress','salePropertyAddr','sellerMailAddr'].includes(fieldId)||typeof selection?.formattedAddress!=='string'||!selection.formattedAddress.trim()||selection.formattedAddress.length>1200||!Array.isArray(selection.components)||selection.components.length>50||selection.components.some(part=>typeof part?.long_name!=='string'||part.long_name.length>500||typeof part.short_name!=='string'||part.short_name.length>500||!Array.isArray(part.types)||part.types.some(type=>typeof type!=='string')))throw new Error('Choose a valid address.');
      const {street,city,state:region,county,zip}=rules._googleAddressParts(selection.components);
      let updates={[fieldId]:selection.formattedAddress};
      if(fieldId==='propAddress')updates={propAddress:street||selection.formattedAddress,propCity:city,propState:region,propCounty:county,propZip:zip};
      if(fieldId==='buyerMailAddr'&&street)updates.buyerMailAddr=[street,city,[region,zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
      // All values are validated and all target controls are fixed. Apply the
      // complete location before a single rule/calculator refresh or render.
      for(const [key,value]of Object.entries(updates))controls.setAnswer(key,value);
      refresh();
    },
    getAnswers:controls.getAnswers,
    visibleControls:id=>controls.snapshot().filter(field=>field.stepId===id&&field.visible&&field.type!=='hidden'),
    outputs:controls.outputs,
    guidance:controls.guidance,
    collect,
    validateStep:id=>{
      const index=steps.indexOf(id);if(index<0)throw new Error('Choose a step in this offer workflow.');
      if(id === 'step0' && !controls.document.getElementById('termsAccepted')?.checked) return {valid:false,message:'Acknowledge the terms above to continue to the property questions.',firstField:'termsAccepted',invalidFields:['termsAccepted']};
      refresh();collect();state.step=index;controls.clearValidation();rules.updateAppraisalAddendumVisibility();
      const valid=rules.validateCurrentStep();
      if(valid&&['step5','step8'].includes(id)){try{attachments.validate({acknowledged:controls.getAnswers().uploadedDisclosureAck===true});}catch(error){const field=error.code==='attachments_unacknowledged'?'uploadedDisclosureAck':'uploadedDisclosureDocs';return {valid:false,message:error.message,firstField:field,invalidFields:[field]};}}
      return {valid,...controls.validation()};
    },
    snapshot:controls.snapshot
  };
}
