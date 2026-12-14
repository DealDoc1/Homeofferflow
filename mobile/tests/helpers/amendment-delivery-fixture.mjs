import {execFileSync} from 'node:child_process';import{fileURLToPath}from'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url)),bridge=fileURLToPath(new URL('./amendment-delivery-bridge.py',import.meta.url));
export function amendmentDeliveryEvidence(buyers=2,sellers=2){return JSON.parse(execFileSync(process.env.HOF_PYTHON||'python3',[bridge],{cwd:root,input:JSON.stringify({buyers,sellers}),encoding:'utf8',maxBuffer:3*1024*1024,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));}
export const actualAmendmentDelivery=amendmentDeliveryEvidence();
export function amendmentDeliveryFixture(evidence=actualAmendmentDelivery){
 const calls=[],state={current:true,saved:structuredClone(evidence.agreement),lostSend:false,capability:true,providerState:'Awaiting Buyer Signature',lostRecover:false},privateBuffers=[];
 const client={auth:{getSession:async()=>({data:{session:{user:{id:evidence.userId},access_token:'fictional'}}})}};
 const options={isCurrent:()=>state.current,fetchImpl:async(url,init)=>{
  const body=init.body?JSON.parse(init.body):null;calls.push({url,init,body});
  if(!body)return Response.json(state.capability?{nativeAmendmentDeliveryVersion:1,nativeAmendmentRecoveryVersion:1}:{});
  if(body.action==='get_native_standalone_draft')return Response.json({nativeStandaloneDraftVersion:1,agreement:state.saved});
  if(body.action==='review_native_amendment_signing')return Response.json(body.clientEmails?evidence.review:evidence.discovery);
  if(body.action==='preview_native_amendment_signing')return new Response(Buffer.from(evidence.pdf,'base64'),{headers:{'Content-Type':'application/pdf','Content-Length':String(Buffer.from(evidence.pdf,'base64').length),'X-HomeOfferFlow-Agreement-Id':evidence.agreement.id,'X-HomeOfferFlow-Agreement-Version':evidence.agreement.version,'X-HomeOfferFlow-Packet-Fingerprint':evidence.review.packetFingerprint}});
  if(body.action==='send_native_amendment_for_signature'){state.saved=structuredClone(evidence.sent);if(state.lostSend)throw Error('Fictional lost reply');return Response.json(evidence.receipt);}
  if(body.action==='review_native_amendment_recovery')return Response.json(evidence.recovery);
  if(body.action==='preview_native_amendment_recovery')return new Response(Buffer.from(evidence.recoveryPdf,'base64'),{headers:{'Content-Type':'application/pdf','Content-Length':String(Buffer.from(evidence.recoveryPdf,'base64').length),...evidence.recoveryHeaders}});
  if(body.action==='recover_native_amendment_for_signature'){state.saved=structuredClone(evidence.recoveredAgreement);if(state.lostRecover)throw Error('Fictional lost recovery reply');return Response.json(evidence.recoveredReceipt);}
  if(new URL(url).pathname==='/api/signwell-status')return Response.json({ok:true,agreementId:state.saved.id,documentId:state.saved.documentId,status:state.providerState});
  throw Error('Unexpected fixture action');
 }};
 return{evidence,calls,state,client,options,privateBuffers};
}
