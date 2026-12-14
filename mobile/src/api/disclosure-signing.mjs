import {loadDisclosureDraft,projectDisclosureDraft,requestDisclosureAction} from './disclosure-drafts.mjs';
import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
const clone=value=>JSON.parse(JSON.stringify(value));
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const HASH=/^[0-9a-f]{64}$/,UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const failure=()=>Object.assign(Error('The signing packet could not be confirmed. Reopen this disclosure and check its saved signing status.'),{code:'disclosure_signing_unconfirmed',customerSafe:true});
export function disclosureSigningRecipients(draft,userId,emails){
 const saved=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
 const parties=[...saved.intake.sellerNames.map(name=>({role:'Seller',name})),...saved.intake.buyerNames.map(name=>({role:'Buyer',name}))];
 if(saved.status!=='draft'||!saved.editable||!Array.isArray(emails)||emails.length!==parties.length||!parties.length||parties.length>4)throw failure();
 const clean=emails.map(email=>typeof email==='string'?email.trim().toLowerCase():'');
 if(clean.some(email=>email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||new Set(clean).size!==clean.length)
  throw Object.assign(failure(),{message:'Enter a different valid signing email for every named seller and buyer.'});
 return parties.map((row,index)=>({id:String(index+1),...row,email:clean[index]}));
}
export function projectDisclosureSigningReview(draft,userId,emails,value){
 const saved=projectDisclosureDraft(draft,{userId,draftId:draft?.id}),recipients=disclosureSigningRecipients(saved,userId,emails);
 if(!plain(value)||Object.keys(value).sort().join(',')!=='draftId,expectedVersion,nativeDisclosureSigningVersion,packet,packetFingerprint,recipients,userId'
  ||value.nativeDisclosureSigningVersion!==1||value.userId!==userId||value.draftId!==saved.id||value.expectedVersion!==saved.version||!HASH.test(value.packetFingerprint||'')
  ||!Array.isArray(value.recipients)||JSON.stringify(value.recipients.map(row=>plain(row)?{id:row.id,role:row.role,name:row.name,email:row.email}:null))!==JSON.stringify(recipients)
  ||value.recipients.some(row=>Object.keys(row).sort().join(',')!=='email,id,name,role')||!plain(value.packet)||Object.keys(value.packet).sort().join(',')!=='included,pageCount'
  ||JSON.stringify(value.packet.included)!==JSON.stringify(['TREC-55-1',...(saved.intake.waterSourceId?['TREC-61-0']:[])])
  ||!Number.isInteger(value.packet.pageCount)||value.packet.pageCount<1||value.packet.pageCount>1000)throw failure();
 return clone(value);
}
const body=(action,draft,recipients)=>({action,nativeDisclosureSigningVersion:1,draftId:draft.id,expectedVersion:draft.version,signerEmails:recipients.map(row=>row.email)});
export async function prepareDisclosureSigning(client,userId,draft,emails,options={}){
 const saved=projectDisclosureDraft(draft,{userId,draftId:draft?.id}),recipients=disclosureSigningRecipients(saved,userId,emails);
 const before=await loadDisclosureDraft(client,userId,saved.id,options);if(JSON.stringify(before)!==JSON.stringify(saved))throw failure();
 try{return projectDisclosureSigningReview(saved,userId,emails,await requestDisclosureAction(client,userId,body('review_native_disclosure_signing',saved,recipients),{timeoutMs:90000,...options}));}
 catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw failure();}
}
export async function sendDisclosureSigning(client,userId,draft,review,{confirmed=false,beforeSend,...options}={}){
 const expected=projectDisclosureDraft(draft,{userId,draftId:draft?.id}),verified=projectDisclosureSigningReview(expected,userId,review?.recipients?.map(row=>row.email),review);
 if(confirmed!==true||typeof beforeSend!=='function')throw failure();
 const timeoutMs=options.timeoutMs??120000;if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('A positive signing timeout is required.');
 const deadline=Date.now()+timeoutMs,check=()=>{if(options.isCurrent&&!options.isCurrent())throw accountChangedError();if(Date.now()>=deadline)throw failure();return true;},args=()=>({...options,isCurrent:check,timeoutMs:Math.max(1,deadline-Date.now())});
 try{
  check();const before=await loadDisclosureDraft(client,userId,expected.id,args());check();if(JSON.stringify(before)!==JSON.stringify(expected))throw failure();
  await beforeSend();check();
  const receipt=await requestDisclosureAction(client,userId,{...body('send_native_disclosure_signing',expected,verified.recipients),packetFingerprint:verified.packetFingerprint,
   confirmed:true,confirmedRecipients:verified.recipients.map(({id,name,email})=>({id,name,email}))},args());check();
  if(!plain(receipt)||Object.keys(receipt).sort().join(',')!=='deliveryConfirmed,documentId,draftId,nativeDisclosureSigningVersion,packetFingerprint,recipientCount,reviewedVersion,testMode,userId'
    ||receipt.nativeDisclosureSigningVersion!==1||receipt.userId!==userId||receipt.draftId!==expected.id||receipt.reviewedVersion!==expected.version||receipt.packetFingerprint!==verified.packetFingerprint
    ||receipt.recipientCount!==verified.recipients.length||receipt.deliveryConfirmed!==true||typeof receipt.testMode!=='boolean'||!UUID.test(receipt.documentId||''))throw failure();
  const after=await loadDisclosureDraft(client,userId,expected.id,args());check();
  if(!after||!['sent','signed'].includes(after.status)||after.editable||JSON.stringify(after.intake)!==JSON.stringify(expected.intake)||after.sourceRevision!==expected.sourceRevision||after.waterSourceRevision!==expected.waterSourceRevision)throw failure();
  return{draft:after,recipientCount:receipt.recipientCount,testMode:receipt.testMode,confirmed:true};
 }catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw failure();}
}
