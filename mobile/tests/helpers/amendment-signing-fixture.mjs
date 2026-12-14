import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createAmendmentSigningReview} from '../../src/amendment/amendment-signing-review.mjs';
const root=fileURLToPath(new URL('../../../',import.meta.url)),bridge=fileURLToPath(new URL('./amendment-signing-review-bridge.py',import.meta.url));
export const actualAmendmentSigning=JSON.parse(execFileSync(process.env.HOF_PYTHON||'python3',[bridge],{cwd:root,input:JSON.stringify({buyers:2,sellers:2}),encoding:'utf8',maxBuffer:2*1024*1024,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));
const clone=value=>JSON.parse(JSON.stringify(value));
export function amendmentSigningFixture(overrides={}){
 const evidence=actualAmendmentSigning,calls=[],state={current:true,saved:clone(evidence.agreement)},buffers=[];
 const services={loadAgreement:async id=>{calls.push({kind:'load',id});return clone(state.saved);},loadRecipients:async()=>{calls.push({kind:'recipients'});return clone(evidence.discovery);},prepare:async(agreement,emails)=>{calls.push({kind:'prepare',emails});const copy=clone(evidence.prepared);copy.recipients.forEach((row,i)=>row.email=emails[i]);return copy;},loadPdf:async()=>{calls.push({kind:'pdf'});const bytes=new Uint8Array(Buffer.from(evidence.pdf,'base64'));buffers.push(bytes);return bytes;},preview:async({bytes,action,isCurrent})=>{calls.push({kind:'preview',bytes,action,isCurrent});return action==='preview'?{opened:true}:{dialogOpened:true};},acknowledgeRecovery:async input=>{calls.push({kind:'ack',...input});},...overrides};
 const model=createAmendmentSigningReview({userId:evidence.userId,agreementId:evidence.agreement.id,requestId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',isCurrent:()=>state.current,services});
 const ready=async()=>{await model.load();evidence.prepared.recipients.forEach((row,i)=>model.setClientEmail(i,row.email));await model.prepare();};
 return{model,evidence,calls,state,buffers,services,ready};
}
