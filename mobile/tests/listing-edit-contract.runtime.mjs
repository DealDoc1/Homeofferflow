import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {updateListingDraft} from '../src/api/listing-drafts.mjs';
const input=JSON.parse(readFileSync(0,'utf8')),requests=[];
const client={auth:{getSession:async()=>({data:{session:{user:{id:input.base.userId},access_token:'fictional-token'}}})}};
let posted=false;
const row=await updateListingDraft(client,input.base.userId,input.base,input.answers,{fetchImpl:async(url,init)=>{
 assert.equal(new URL(url).origin,'https://www.homeofferflow.com');
 const body=init.body?JSON.parse(init.body):null;requests.push({url,body});
 let value;
 if(new URL(url).searchParams.get('scope')==='approved_brokerage_sources')value={nativeListingEditVersion:1,sources:input.sources};
 else if(body){assert.equal(body.action,input.base.formCode==='TXR-1101'?'update_txr_1101_draft':'update_txr_1102_draft');posted=true;value=input.response;}
 else value={nativeListingDraftVersion:1,agreement:posted?input.current:input.base};
 return new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
}});
process.stdout.write(JSON.stringify({row,body:requests.find(r=>r.body)?.body}));
