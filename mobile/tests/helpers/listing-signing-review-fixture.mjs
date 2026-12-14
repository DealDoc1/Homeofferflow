import {listingSaveFixture,owner} from './listing-save-fixture.mjs';
export {owner};
export async function listingReviewFixture(code='TXR-1101'){
 const f=listingSaveFixture(),session=f.session(),model=await f.interview(session,code),saved=await session.save(model.collect()),row=saved.agreement,base=f.apiOptions.fetchImpl,requests=[],flags={capability:1,deliveryVersion:1,badProof:false,badMime:false,gate:null,sendStatus:200,sendLost:false,receiptPatch:null,status:'Awaiting Buyer Signature',statusDocumentId:null,afterSend:null};
 const value={nativeListingSigningReviewVersion:1,agreementId:row.id,agreementVersion:row.version,formCode:code,applySigningOrder:false,readyForDelivery:false,packetFingerprint:'a'.repeat(64),reviewFingerprint:'b'.repeat(64),recipients:[{id:'1',name:row.clientNames[0],email:'',label:code==='TXR-1101'?'Seller':'Landlord',emailEditable:true},{id:'associate',name:'QA Agent',email:'agent@example.test',label:'Associate signer (your account)',emailEditable:false}],packet:{pageCount:8,included:[{code,label:'Listing agreement',startPage:1,endPage:8,informationOnly:false}],pending:[],otherDocuments:'',remainingActions:[]}};
 value.packet.pending=row.answers.addenda.map(code=>({code,label:'Selected related document',reason:'Not prepared'}));
 const fetchImpl=async(url,init)=>{
  const target=new URL(url),body=init.body?JSON.parse(init.body):null;requests.push({url,init,body});if(flags.gate)await flags.gate;
  if(target.searchParams.get('scope')==='approved_brokerage_sources'){const response=await base(url,init),catalog=await response.json();return Response.json({...catalog,nativeListingSigningReviewVersion:flags.capability,nativeListingDeliveryVersion:flags.deliveryVersion,nativeListingRecoveryVersion:1});}
  if(body?.action==='review_native_listing_signing'){if(flags.createUnknown)return Response.json({error:'Existing creation attempt'},{status:403});const copy=structuredClone(value);if(body.clientEmails){copy.readyForDelivery=true;copy.recipients[0].email=body.clientEmails[0];if(body.brokerSigner)Object.assign(copy.recipients.at(-1),body.brokerSigner,{emailEditable:false,nameEditable:false});}return Response.json(copy);}
  if(body?.action==='preview_native_listing_signing')return new Response(new TextEncoder().encode('%PDF-1.7 original signing packet'),{headers:{'Content-Type':flags.badMime?'text/html':'application/pdf','X-HomeOfferFlow-Agreement-Id':row.id,'X-HomeOfferFlow-Agreement-Version':row.version,'X-HomeOfferFlow-Packet-Fingerprint':value.packetFingerprint,'X-HomeOfferFlow-Review-Fingerprint':flags.badProof?'c'.repeat(64):value.reviewFingerprint}});
  if(body?.action==='send_native_listing_for_signature'){
   const stored=f.rows.get(row.id);stored.status=flags.createUnknown?'draft':'sent';stored.signingStatus=flags.createUnknown?null:'sent';stored.documentId=flags.createUnknown?null:'qa-provider';flags.savedRecipients=body.confirmedRecipients;
   flags.afterSend?.();if(flags.sendLost)throw Error('PRIVATE fictional lost response');
   const receipt={ok:true,nativeListingDeliveryVersion:1,nativeListingSigningReviewVersion:1,agreementId:row.id,reviewedAgreementVersion:row.version,formCode:row.formCode,packetFingerprint:value.packetFingerprint,reviewFingerprint:value.reviewFingerprint,deliveryConfirmed:true,deliveryState:'sent',documentId:'qa-provider',recipientCount:value.recipients.length,testMode:true,signingUrls:['https://private.example.test/sign'],...flags.receiptPatch};
   return Response.json(flags.sendStatus===200?{status:'ok',signwell:receipt}:{error:'PRIVATE upstream diagnostic'},{status:flags.sendStatus});
  }
  if(['review_native_listing_recovery','preview_native_listing_recovery','recover_native_listing_for_signature'].includes(body?.action)){
   const proof={...structuredClone(value),nativeListingDeliveryVersion:1,recoveryProtocolVersion:1,readyForDelivery:true,documentId:'qa-provider',requestFingerprint:'c'.repeat(64),reviewFingerprint:'d'.repeat(64)};
   proof.recipients=proof.recipients.map((row,index)=>({...row,...flags.savedRecipients?.[index],emailEditable:false,nameEditable:false}));
   if(body.action==='review_native_listing_recovery')return Response.json(proof);
   if(body.action==='preview_native_listing_recovery')return new Response(new TextEncoder().encode('%PDF-1.7 original signing packet'),{headers:{'Content-Type':'application/pdf','X-HomeOfferFlow-Agreement-Id':row.id,'X-HomeOfferFlow-Agreement-Version':row.version,'X-HomeOfferFlow-Packet-Fingerprint':proof.packetFingerprint,'X-HomeOfferFlow-Review-Fingerprint':proof.reviewFingerprint,'X-HomeOfferFlow-Document-Id':'qa-provider','X-HomeOfferFlow-Request-Fingerprint':proof.requestFingerprint}});
   const stored=f.rows.get(row.id);stored.status='sent';stored.signingStatus='sent';return Response.json({status:'ok',signwell:{...proof,ok:true,reviewedAgreementVersion:row.version,deliveryConfirmed:true,deliveryState:'sent',recipientCount:proof.recipients.length,testMode:true,recovered:true}});
  }
  if(target.pathname==='/api/signwell-status'&&body?.action==='download_completed_pdf')return base(url,init);
  if(target.pathname==='/api/signwell-status'){
   const stored=f.rows.get(row.id),states={'Buyer Signatures Complete':'signed','Cancelled':'void','Draft - not sent':'draft'};stored.status=states[flags.status]||'sent';stored.signingStatus=flags.status==='Buyer Signatures Complete'?'completed':stored.status;
   flags.afterStatus?.(stored);return Response.json({ok:true,agreementId:body.agreementId,documentId:flags.statusDocumentId||stored.documentId,status:flags.status});
  }
  if(target.searchParams.get('scope')==='native_listing_draft')return base(url,init);
  throw Error('Unexpected API action');
 };
 return {...f,row,value,requests,flags,options:{fetchImpl}};
}
