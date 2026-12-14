import {buildRepresentationPacketSelection} from './representation-packet-selection.mjs';
const clone=value=>JSON.parse(JSON.stringify(value));
const NAMES=['includeInformationNotice','noticeConsumerRole','noticeAdditionalNotice','noticeAcknowledgment','includeAgentIabs'];
export function createRepresentationPacketChoices(initialOptions){
 let active=true,options=clone(initialOptions),noticeSource=null,iabs=null,choiceContext={};
 let values={includeInformationNotice:false,noticeConsumerRole:'',noticeAdditionalNotice:'',noticeAcknowledgment:false,includeAgentIabs:false};
 const check=()=>{if(!active)throw Error('Packet document choices are closed.');};
 const noticeCurrent=()=>options.enabled&&noticeSource&&options.noticeSource?.id===noticeSource.id&&options.noticeSource.revision===noticeSource.revision;
 const iabsCurrent=()=>options.enabled&&iabs&&options.iabs?.documentId===iabs.documentId&&options.iabs.updatedAt===iabs.updatedAt;
 const fields=()=>{check();return [
  {name:'includeInformationNotice',label:'General Information and Notice to Consumers (TXR-1506)',type:'checkbox',value:values.includeInformationNotice,visible:true,disabled:!values.includeInformationNotice&&(!options.enabled||!options.noticeSource),help:!options.enabled?'Related document selection is currently unavailable.':!options.noticeSource?'An approved General Information notice is not currently available.':'Include the notice with this agreement.'},
  {name:'noticeConsumerRole',label:'Consumer transaction role',value:values.noticeConsumerRole,visible:values.includeInformationNotice,required:true,options:[{value:'buyer',label:'Buyer'},{value:'tenant',label:'Tenant'}]},
  {name:'noticeAdditionalNotice',label:'Other notice text (optional)',value:values.noticeAdditionalNotice,visible:values.includeInformationNotice,maxLength:1000},
  {name:'noticeAcknowledgment',label:'I confirm the consumer will receive, read, and acknowledge this general information notice. This notice does not create representation.',type:'checkbox',value:values.noticeAcknowledgment,visible:values.includeInformationNotice},
  {name:'includeAgentIabs',label:'My saved IABS (information only)',type:'checkbox',value:values.includeAgentIabs,visible:true,disabled:!values.includeAgentIabs&&(!options.enabled||!options.iabs),help:options.iabs?`Saved PDF: ${options.iabs.filename}. It has no signature fields.`:options.iabsError?'Your saved IABS could not be loaded. Refresh document availability to try again.':'Upload your brokerage-approved IABS under My IABS before including it.'}
 ].filter(field=>field.visible).map(field=>({...field,choiceContext}));};
 function validate(){
  check();const errors={};
  if(values.includeInformationNotice){
   if(!noticeCurrent())errors.includeInformationNotice='The General Information source changed or is unavailable. Clear this choice and select the current source again.';
   if(!['buyer','tenant'].includes(values.noticeConsumerRole))errors.noticeConsumerRole='Choose Buyer or Tenant.';
   if(values.noticeAdditionalNotice.length>1000)errors.noticeAdditionalNotice='Keep other notice text within 1000 characters.';
   if(!values.noticeAcknowledgment)errors.noticeAcknowledgment='Confirm that the consumer will receive, read, and acknowledge the notice.';
  }
  if(values.includeAgentIabs&&!iabsCurrent())errors.includeAgentIabs='Your saved IABS changed or is unavailable. Clear this choice and select the current copy again.';
  return errors;
 }
 return Object.freeze({
  names:[...NAMES],getFields:fields,validate,
  getValues(){check();return {...values};},
  setOptions(value){check();options=clone(value);choiceContext={};},
  set(name,value){
   check();if(!NAMES.includes(name))throw Error('Choose an available packet question.');
   if(['includeInformationNotice','noticeAcknowledgment','includeAgentIabs'].includes(name)){
    if(typeof value!=='boolean')throw TypeError('Choose the document explicitly.');
    if(name==='includeInformationNotice'&&value){if(!options.enabled||!options.noticeSource)throw Error('Refresh the notice availability first.');noticeSource=clone(options.noticeSource);}
    if(name==='includeAgentIabs'&&value){if(!options.enabled||!options.iabs)throw Error('Refresh your saved IABS first.');iabs=clone(options.iabs);}
   }else if(typeof value!=='string')throw TypeError('Enter a valid notice answer.');
   values[name]=value;
  },
  collect(){
   check();if(Object.keys(validate()).length)throw Error('Review the packet document choices.');
   const selection={version:1,includeAgentIabs:values.includeAgentIabs,informationNotice:values.includeInformationNotice?{formSourceId:noticeSource.id,expectedSourceRevision:noticeSource.revision,consumerRole:values.noticeConsumerRole,additionalNotice:values.noticeAdditionalNotice,noticeAcknowledgment:values.noticeAcknowledgment}:null};
   if(values.includeAgentIabs)selection.expectedIabs={documentId:iabs.documentId,updatedAt:iabs.updatedAt};
   return buildRepresentationPacketSelection(selection);
  },
  dispose(){active=false;options=null;noticeSource=null;iabs=null;values={};}
 });
}
