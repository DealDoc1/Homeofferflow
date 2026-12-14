import test from 'node:test';
import assert from 'node:assert/strict';
import {checkRepresentationSigningStatus} from '../src/api/representation-drafts.mjs';
import {owner,row} from './helpers/representation-fixtures.mjs';
const id='22222222-2222-4222-8222-222222222222';
function fixture(label='Awaiting Buyer Signature',status='sent'){
 const source=row(id);source.signwell_document_id='provider-id';const calls=[];
 const result={ok:true,agreementId:id,documentId:'provider-id',status:label,recipientStatuses:[{email:'PRIVATE'}]};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fixture'}}})}};
 const f={source,result,calls,client,after:()=>{source.status=status;source.updated_at='2026-12-08T12:05:00Z';}};
 f.options={fetchImpl:async(url,init)=>{calls.push({url,init});if(init.method==='GET')return new Response(JSON.stringify({agreement:source}),{headers:{'Content-Type':'application/json'}});f.after();return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}});}};return f;
}
test('existing owned status endpoint recognizes partial/completed/closed/draft states without sending or exposing recipients',async()=>{
 for(const [label,status,state] of [['Awaiting Buyer Signature','sent','sent'],['Partially Signed','sent','sent'],['Buyer Signatures Complete','signed','signed'],['Declined','void','void'],['Draft - not sent','draft','draft']]){const f=fixture(label,status),r=await checkRepresentationSigningStatus(f.client,owner,id,f.options);assert.equal(r.deliveryState,state);assert.equal(r.agreement.userId,owner);assert.doesNotMatch(JSON.stringify(r),/PRIVATE|recipientStatuses/);assert.equal(f.calls.length,3);assert.equal(f.calls[1].url,'https://www.homeofferflow.com/api/signwell-status');assert.deepEqual(JSON.parse(f.calls[1].init.body),{agreementId:id});assert.ok(f.calls.every(c=>c.init.credentials==='omit'));}
});
test('unknown/bounced/error states, wrong document identity and unsuccessful status replies cannot confirm delivery',async()=>{
 for(const change of [r=>r.status='unsigned',r=>r.status='Bounced',r=>r.status='Error',r=>r.status='future state',r=>r.agreementId=owner,r=>r.documentId='other',r=>r.ok=false]){const f=fixture();change(f.result);await assert.rejects(checkRepresentationSigningStatus(f.client,owner,id,f.options),{code:'representation_unconfirmed'});assert.equal(f.calls.length,2);}
});
test('missing provider record or changed owned record fails closed before releasing recovery',async()=>{
 const f=fixture();f.source.signwell_document_id=null;await assert.rejects(checkRepresentationSigningStatus(f.client,owner,id,f.options));assert.equal(f.calls.length,1);
 for(const after of [f=>f.source.signwell_document_id='other',f=>f.source.agent_user_id='other',f=>f.source.status='draft']){const g=fixture();g.after=()=>after(g);await assert.rejects(checkRepresentationSigningStatus(g.client,owner,id,g.options));assert.equal(g.calls.length,3);}
});
