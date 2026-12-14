import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {loadDisclosureHistory} from '../mobile/src/api/disclosure-drafts.mjs';
const {owner,pages}=JSON.parse(readFileSync(0,'utf8'));let index=0,cursor=null;const ids=new Set();
const client={auth:{getSession:async()=>({data:{session:{access_token:'fictional',user:{id:owner}}}})}};
for(const expected of pages){const result=await loadDisclosureHistory(client,owner,cursor,{fetchImpl:async(url,init)=>{assert.equal(JSON.parse(init.body).cursor,cursor);index++;return Response.json(expected);}});
 for(const row of result.items){assert.equal(ids.has(row.id),false);ids.add(row.id);assert.equal('responseData' in row,false);}cursor=result.nextCursor;}
assert.equal(ids.size,60);assert.equal(index,3);assert.equal(cursor,null);
