import {loadDisclosureDraft,projectDisclosureDraft,requestDisclosureAction} from './disclosure-drafts.mjs';
import {accountChangedError} from '../auth/session-recovery-fetch.mjs';
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v),hash=/^[0-9a-f]{64}$/,uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const failure=()=>Object.assign(Error('The existing signing request could not be confirmed. Reopen the disclosure and check its saved status.'),{code:'disclosure_recovery_unconfirmed',customerSafe:true});
export function projectDisclosureRecovery(draft,userId,value){
 const saved=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
 if(saved.status!=='draft'||saved.editable||!plain(value)||Object.keys(value).sort().join(',')!=='documentId,draftId,expectedVersion,nativeDisclosureRecoveryVersion,packet,recipients,recoveryFingerprint,userId'
  ||value.nativeDisclosureRecoveryVersion!==1||value.userId!==userId||value.draftId!==saved.id||value.expectedVersion!==saved.version||!uuid.test(value.documentId||'')||!hash.test(value.recoveryFingerprint||''))throw failure();
 const parties=[...saved.intake.sellerNames.map(name=>({name,role:'Seller'})),...saved.intake.buyerNames.map(name=>({name,role:'Buyer'}))];
 if(!Array.isArray(value.recipients)||value.recipients.length!==parties.length||!parties.length||parties.length>4
  ||value.recipients.some((r,i)=>!plain(r)||Object.keys(r).sort().join(',')!=='email,id,name,role'||r.id!==String(i+1)||r.name!==parties[i].name||r.role!==parties[i].role
   ||typeof r.email!=='string'||r.email!==r.email.trim()||r.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email))
  ||new Set(value.recipients.map(r=>r.email.toLowerCase())).size!==parties.length
  ||!plain(value.packet)||Object.keys(value.packet).sort().join(',')!=='included,pageCount'
  ||JSON.stringify(value.packet.included)!==JSON.stringify(['TREC-55-1',...(saved.intake.waterSourceId?['TREC-61-0']:[])])
  ||!Number.isInteger(value.packet.pageCount)||value.packet.pageCount<1||value.packet.pageCount>1000)throw failure();
 return JSON.parse(JSON.stringify(value));
}
const body=(action,draft)=>({action,nativeDisclosureRecoveryVersion:1,draftId:draft.id,expectedVersion:draft.version});
async function operation(client,userId,draft,options,task){
 const saved=projectDisclosureDraft(draft,{userId,draftId:draft?.id});if(saved.status!=='draft'||saved.editable)throw failure();
 const timeoutMs=options.timeoutMs??90000;if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('A positive recovery timeout is required.');
 const deadline=Date.now()+timeoutMs,check=()=>{if(options.isCurrent&&!options.isCurrent())throw accountChangedError();if(Date.now()>=deadline)throw failure();return true;};
 const args=()=>({...options,isCurrent:check,timeoutMs:Math.max(1,deadline-Date.now())});
 try{check();const before=await loadDisclosureDraft(client,userId,saved.id,args());check();if(JSON.stringify(before)!==JSON.stringify(saved))throw failure();return await task(saved,args,check);}
 catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw failure();}
}
export async function prepareDisclosureRecovery(client,userId,draft,options={}){
 return operation(client,userId,draft,options,async(saved,args,check)=>{
  const value=await requestDisclosureAction(client,userId,body('review_native_disclosure_recovery',saved),args());check();
  const review=projectDisclosureRecovery(saved,userId,value);
  const after=await loadDisclosureDraft(client,userId,saved.id,args());check();if(JSON.stringify(after)!==JSON.stringify(saved))throw failure();return review;
 });
}
export async function resumeDisclosureSigning(client,userId,draft,review,{confirmed=false,beforeSend,...options}={}){
 const verified=projectDisclosureRecovery(draft,userId,review);if(confirmed!==true||typeof beforeSend!=='function')throw failure();
 return operation(client,userId,draft,{timeoutMs:120000,...options},async(saved,args,check)=>{
  await beforeSend();check();
  const value=await requestDisclosureAction(client,userId,{...body('resume_native_disclosure_signing',saved),recoveryFingerprint:verified.recoveryFingerprint,
   confirmed:true,confirmedRecipients:verified.recipients.map(({id,name,email})=>({id,name,email}))},args());check();
  if(!plain(value)||Object.keys(value).sort().join(',')!=='deliveryConfirmed,documentId,draftId,nativeDisclosureRecoveryVersion,recipientCount,recoveryFingerprint,reviewedVersion,testMode,userId'
   ||value.nativeDisclosureRecoveryVersion!==1||value.userId!==userId||value.draftId!==saved.id||value.reviewedVersion!==saved.version||value.documentId!==verified.documentId
   ||value.recoveryFingerprint!==verified.recoveryFingerprint||value.recipientCount!==verified.recipients.length||value.deliveryConfirmed!==true||typeof value.testMode!=='boolean')throw failure();
  const after=await loadDisclosureDraft(client,userId,saved.id,args());check();
  if(!after||after.editable||!['sent','signed'].includes(after.status)||JSON.stringify(after.intake)!==JSON.stringify(saved.intake)||after.sourceRevision!==saved.sourceRevision||after.waterSourceRevision!==saved.waterSourceRevision)throw failure();
  return{draft:after,recipientCount:value.recipientCount,testMode:value.testMode,confirmed:true};
 });
}
