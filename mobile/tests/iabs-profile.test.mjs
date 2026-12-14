import test from 'node:test';
import assert from 'node:assert/strict';
import { loadIabsProfile, downloadIabsProfile, uploadIabsProfile, removeIabsProfile, validateIabsSelection, projectIabsDocument, IABS_MAX_BYTES } from '../src/api/iabs-profile.mjs';
const user='12345678-1234-4234-8234-123456789abc';
const bytes=new Uint8Array([37,80,68,70,45,81,65]);
const row={id:'22345678-1234-4234-8234-123456789abc',user_id:user,document_type:'iabs',storage_bucket:'agent-documents',storage_path:`${user}/iabs.pdf`,mime_type:'application/pdf',byte_size:bytes.length,updated_at:'2026-12-07T00:00:00Z',original_filename:'QA-IABS.pdf',private:'never-project'};
function fixture(responses,{timeoutMs=200,isCurrent=()=>true}={}) {
  let active=user;const calls=[];
  const client={auth:{getSession:async()=>({data:{session:{user:{id:active},access_token:'fictional-session'}}}),refreshSession:async()=>({data:{session:{user:{id:active},access_token:'fictional-refresh'}}})}};
  const options={storageBaseUrl:'https://fictional.supabase.co',publicKey:'fictional-public-key',isCurrent,timeoutMs,fetchImpl:async(url,init)=>{
    calls.push({url:new URL(url),init});const value=responses.shift();if(value instanceof Error)throw value;if(typeof value==='function')return value();return new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}});
  }};
  return {client,options,calls,switch:()=>{active='32345678-1234-4234-8234-123456789abc';}};
}
const doc=projectIabsDocument(row,user);
test('metadata uses owner API and exposes only safe document details, including empty',async()=>{
 const f=fixture([{document:row},{document:null}]);assert.deepEqual(await loadIabsProfile(f.client,user,f.options),doc);assert.equal(await loadIabsProfile(f.client,user,f.options),null);assert.equal(f.calls[0].url.searchParams.get('scope'),'agent_iabs_profile');assert.equal(doc.private,undefined);assert.equal(doc.storage_path,undefined);
});
test('rejects another owner/path/type and malformed metadata rather than false empty',async()=>{
 for(const patch of [{user_id:'another'},{storage_path:'another/iabs.pdf'},{mime_type:'text/html'},{byte_size:0},{updated_at:'invalid'},{id:'bad'}])assert.throws(()=>projectIabsDocument({...row,...patch},user));
 const f=fixture([{}]);await assert.rejects(loadIabsProfile(f.client,user,f.options),/could not be loaded/);
});
test('validates actual PDF bytes, 10MB limit and safe filename before any request',()=>{
 assert.equal(validateIabsSelection(' QA.pdf ',bytes).name,'QA.pdf');
 for(const [name,data] of [['x.pdf',new Uint8Array([60,104,116,109,108])],['bad\n.pdf',bytes],['x.pdf',new Uint8Array(IABS_MAX_BYTES+1)],['x.txt',bytes]])assert.throws(()=>validateIabsSelection(name,data));
});
test('upload follows exact owner-scoped signed path and saves server-derived metadata only',async()=>{
 const f=fixture([{document:null},{upload:{bucket:'agent-documents',path:`${user}/iabs.pdf`,token:'fictional-signed-token'}},{Key:'confirmed'},{document:row}]);
 assert.deepEqual(await uploadIabsProfile(f.client,user,{name:row.original_filename,bytes},null,f.options),doc);
 assert.equal(f.calls.length,4);assert.equal(f.calls[2].init.method,'PUT');assert.equal(f.calls[2].url.pathname,`/storage/v1/object/upload/sign/agent-documents/${user}/iabs.pdf`);assert.equal(f.calls[2].url.searchParams.get('token'),'fictional-signed-token');assert.deepEqual(f.calls[2].init.body,bytes);assert.equal(f.calls[2].init.headers['cache-control'],'max-age=0');assert.deepEqual(JSON.parse(f.calls[3].init.body),{action:'save_agent_iabs_metadata',original_filename:row.original_filename,byte_size:bytes.length});
});
test('replacement requires same saved version and never overwrites unexpected document',async()=>{
 const f=fixture([{document:{...row,updated_at:'2026-12-07T01:00:00Z'}}]);await assert.rejects(uploadIabsProfile(f.client,user,{name:'QA.pdf',bytes},doc,f.options),/changed/);assert.equal(f.calls.length,1);
});
test('foreign signed upload path is rejected before binary transmission',async()=>{
 const f=fixture([{document:null},{upload:{bucket:'agent-documents',path:'foreign/iabs.pdf',token:'private-provider-token'}}]);await assert.rejects(uploadIabsProfile(f.client,user,{name:'QA.pdf',bytes},null,f.options),/could not be loaded/);assert.equal(f.calls.length,2);
});
test('partial upload or metadata failure reports uncertain save without exposing provider errors',async()=>{
 for(const tail of [[new Error('secret-token-in-provider-error')],[{Key:'confirmed'},new Error('secret-token-in-provider-error')]]){
  const f=fixture([{document:null},{upload:{bucket:'agent-documents',path:`${user}/iabs.pdf`,token:'fictional'}},...tail]);
  await assert.rejects(uploadIabsProfile(f.client,user,{name:'QA.pdf',bytes},null,f.options),error=>error.code==='iabs_save_unconfirmed'&&!error.message.includes('secret-token'));
 }
});
test('download validates same version before and after bytes, and uses authenticated storage',async()=>{
 const f=fixture([{document:row},()=>new Response(bytes,{headers:{'Content-Type':'application/pdf'}}),{document:row}]);
 assert.deepEqual(await downloadIabsProfile(f.client,user,doc,f.options),bytes);assert.equal(f.calls[1].url.pathname,`/storage/v1/object/authenticated/agent-documents/${user}/iabs.pdf`);
 const bad=fixture([{document:row},()=>new Response('<html>',{headers:{'Content-Type':'text/html'}})]);await assert.rejects(downloadIabsProfile(bad.client,user,doc,bad.options));
 const changed=fixture([{document:row},()=>new Response(bytes,{headers:{'Content-Type':'application/pdf'}}),{document:{...row,updated_at:'2026-12-08T00:00:00Z'}}]);await assert.rejects(downloadIabsProfile(changed.client,user,doc,changed.options));
});
test('account change after preparing an upload prevents any binary or metadata write',async()=>{
 let f;f=fixture([{document:null},()=>{f.switch();return new Response(JSON.stringify({upload:{bucket:'agent-documents',path:`${user}/iabs.pdf`,token:'fictional'}}));}]);await assert.rejects(uploadIabsProfile(f.client,user,{name:'QA.pdf',bytes},null,f.options),e=>e.code==='account_changed');assert.equal(f.calls.length,2);
});
test('account epoch gate stops same-account old work and read deadline covers stuck authentication',async()=>{
 const f=fixture([],{isCurrent:()=>false});await assert.rejects(loadIabsProfile(f.client,user,f.options),e=>e.code==='account_changed');assert.equal(f.calls.length,0);
 f.options.isCurrent=()=>true;f.options.timeoutMs=10;f.client.auth.getSession=()=>new Promise(()=>{});await assert.rejects(loadIabsProfile(f.client,user,f.options),/could not be loaded/);
});
test('rapid duplicate upload cannot start a second write sequence',async()=>{
 let release;const f=fixture([()=>new Promise(r=>{release=r;})]);const first=uploadIabsProfile(f.client,user,{name:'QA.pdf',bytes},null,f.options);await new Promise(r=>setImmediate(r));await assert.rejects(uploadIabsProfile(f.client,user,{name:'QA.pdf',bytes},null,f.options),/already in progress/);release(new Response(JSON.stringify({document:row})));await assert.rejects(first,/changed/);assert.equal(f.calls.length,1);
});

test('removal deletes only the fixed owner object and exact metadata version, then verifies absence',async()=>{
 const f=fixture([{document:row},[],[{id:row.id}],{document:null}]);
 assert.equal(await removeIabsProfile(f.client,user,doc,f.options),null);
 assert.deepEqual(JSON.parse(f.calls[1].init.body),{prefixes:[`${user}/iabs.pdf`]});
 assert.equal(f.calls[1].init.method,'DELETE');assert.equal(f.calls[2].url.searchParams.get('user_id'),`eq.${user}`);assert.equal(f.calls[2].url.searchParams.get('id'),`eq.${row.id}`);assert.equal(f.calls[2].url.searchParams.get('updated_at'),`eq.${row.updated_at}`);
});
test('changed removal target prevents all deletes; partial removal reports uncertainty',async()=>{
 const changed=fixture([{document:{...row,updated_at:'2026-12-08T00:00:00Z'}}]);await assert.rejects(removeIabsProfile(changed.client,user,doc,changed.options),/changed/);assert.equal(changed.calls.length,1);
 const partial=fixture([{document:row},[],[]]);await assert.rejects(removeIabsProfile(partial.client,user,doc,partial.options),e=>e.code==='iabs_remove_unconfirmed');assert.equal(partial.calls.length,3);
});
test('account switch between object removal and metadata removal stops further mutations',async()=>{
 let f;f=fixture([{document:row},()=>{f.switch();return new Response('[]');}]);await assert.rejects(removeIabsProfile(f.client,user,doc,f.options),e=>e.code==='account_changed');assert.equal(f.calls.length,2);
});
