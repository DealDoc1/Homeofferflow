const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const id=value=>typeof value==='string'&&UUID.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const text=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max;
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const keys=(value,wanted)=>object(value)&&Object.keys(value).length===wanted.length&&wanted.every(key=>Object.hasOwn(value,key));
const fail=()=>{throw Object.assign(Error('Refresh the packet document choices before saving.'),{code:'representation_packet_selection',customerSafe:true});};
export function buildRepresentationPacketSelection(value){
 if(!object(value)||value.version!==1||typeof value.includeAgentIabs!=='boolean')return fail();
 const expected=['version','includeAgentIabs','informationNotice',...(value.includeAgentIabs?['expectedIabs']:[])];if(!keys(value,expected))return fail();
 const result={version:1,includeAgentIabs:value.includeAgentIabs,informationNotice:null};
 if(value.informationNotice!==null){
  const n=value.informationNotice;
  if(!keys(n,['formSourceId','expectedSourceRevision','consumerRole','additionalNotice','noticeAcknowledgment'])||!id(n.formSourceId)||!text(n.expectedSourceRevision,200)||!['buyer','tenant'].includes(n.consumerRole)||typeof n.additionalNotice!=='string'||n.additionalNotice.length>1000||n.noticeAcknowledgment!==true)return fail();
  result.informationNotice={formSourceId:n.formSourceId,expectedSourceRevision:n.expectedSourceRevision,consumerRole:n.consumerRole,additionalNotice:n.additionalNotice,noticeAcknowledgment:true};
 }
 if(value.includeAgentIabs){const i=value.expectedIabs;if(!keys(i,['documentId','updatedAt'])||!id(i.documentId)||!text(i.updatedAt,128))return fail();result.expectedIabs={documentId:i.documentId,updatedAt:i.updatedAt};}
 return !result.includeAgentIabs&&!result.informationNotice?null:result;
}
export function representationPacketMatches(actual,requested){
 const expected=buildRepresentationPacketSelection(requested);
 if(expected?.informationNotice){
  // Compare against the server's whitespace-only notice normalization; do not
  // calculate compensation, choose terms or change the submitted source values.
  expected.informationNotice.additionalNotice=expected.informationNotice.additionalNotice.replace(/[\u0009-\u000d\u001c-\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/gu,' ').replace(/^ | $/g,'');
 }
 return JSON.stringify(actual)===JSON.stringify(expected);
}
export function projectRepresentationPacket(value,signerPlan){
 if(value===undefined)return null;
 if(!object(value)||value.version!==1||typeof value.include_agent_iabs!=='boolean'||!Array.isArray(value.documents)||value.documents.length>1)return fail();
 if(!keys(value,['version','documents','include_agent_iabs',...(value.include_agent_iabs?['iabs_profile_document_id','iabs_profile_updated_at']:[])]))return fail();
 const result={version:1,includeAgentIabs:value.include_agent_iabs,informationNotice:null};
 if(value.documents.length){
  const n=value.documents[0];
  if(!keys(n,['form_code','form_source_id','source_revision','consumer_role','additional_notice','notice_acknowledgment','signer_plan','signing_map_revision'])||n.form_code!=='TXR-1506'||!['clients_and_associate','clients_and_broker'].includes(signerPlan)||n.signer_plan!==(signerPlan==='clients_and_associate'?'consumers_and_associate':'consumers_and_broker')||!text(n.signing_map_revision,200))return fail();
  result.informationNotice={formSourceId:n.form_source_id,expectedSourceRevision:n.source_revision,consumerRole:n.consumer_role,additionalNotice:n.additional_notice,noticeAcknowledgment:n.notice_acknowledgment};
 }
 if(value.include_agent_iabs)result.expectedIabs={documentId:value.iabs_profile_document_id,updatedAt:value.iabs_profile_updated_at};
 return buildRepresentationPacketSelection(result);
}
