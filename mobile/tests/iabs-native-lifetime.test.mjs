import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAccountRequestGate} from '../src/data/account-request-gate.mjs';
import {validateIabsSelection,IABS_MAX_BYTES} from '../src/api/iabs-profile.mjs';
import {openCompletedOfferPdf} from '../src/api/completed-offer-pdf-preview.mjs';
const source=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
const bytes=new Uint8Array([37,80,68,70,45,81,65]);
function arrow(name,deps){const start=source.indexOf(`  const ${name} = useCallback(`),end=source.indexOf('  }, [',start);return source.slice(start+`  const ${name} = useCallback(`.length,end+3);}
function picker({choose=async()=>({canceled:false,assets:[{uri:'file:///cache/DocumentPicker/qa.pdf',name:'QA.pdf'}]}),size=bytes.length,read=async()=>bytes}={}){
 const gate=createAccountRequestGate();gate.setUser('qa-account');let deleted=0,reads=0;
 class File{constructor(uri){this.uri=uri;this.exists=true;this.size=size;}async bytes(){reads++;return read();}async delete(){this.exists=false;deleted++;}}
 const callback=new Function('session','requestGateRef','DocumentPicker','File','Directory','Paths','iabsPickerCacheCleanupRef','IABS_MAX_BYTES','validateIabsSelection','return ('+arrow('chooseMyIabs')+');')({user:{id:'qa-account'}},{current:gate},{getDocumentAsync:choose},File,function Directory(){this.uri='file:///cache/DocumentPicker/';},{cache:{uri:'file:///cache/'}},{current:Promise.resolve(true)},IABS_MAX_BYTES,validateIabsSelection);
 return {callback,gate,deleted:()=>deleted,reads:()=>reads};
}
test('actual picker requests one cached PDF, reads bytes and deletes only its temporary copy',async()=>{
 let options;const f=picker({choose:async args=>{options=args;return {canceled:false,assets:[{uri:'file:///cache/DocumentPicker/qa.pdf',name:'QA.pdf'}]};}});assert.deepEqual(await f.callback(),{name:'QA.pdf',bytes});assert.deepEqual(options,{type:'application/pdf',multiple:false,copyToCacheDirectory:true});assert.equal(f.deleted(),1);
});
test('cancel does not read files and URI outside picker cache is never read or deleted',async()=>{
 const canceled=picker({choose:async()=>({canceled:true})});assert.equal(await canceled.callback(),null);assert.equal(canceled.reads(),0);
 const outside=picker({choose:async()=>({canceled:false,assets:[{uri:'file:///documents/original.pdf',name:'QA.pdf'}]})});await assert.rejects(outside.callback());assert.equal(outside.reads(),0);assert.equal(outside.deleted(),0);
});
test('oversized selected file is removed without reading and unreadable file is cleaned',async()=>{
 const large=picker({size:IABS_MAX_BYTES+1});await assert.rejects(large.callback(),/10 MB/);assert.equal(large.reads(),0);assert.equal(large.deleted(),1);
 const failed=picker({read:async()=>{throw Error('read failed')}});await assert.rejects(failed.callback());assert.equal(failed.deleted(),1);
});
test('same-account sign-out/sign-in while file read runs discards and deletes selected PDF',async()=>{
 let finish;const f=picker({read:()=>new Promise(r=>{finish=r})});const pending=f.callback();await new Promise(r=>setImmediate(r));f.gate.setUser(null);f.gate.setUser('qa-account');finish(bytes);await assert.rejects(pending,/account changed/);assert.equal(f.deleted(),1);
});
test('actual IABS preview callback uses distinct cache and rejects an expired account epoch',async()=>{
 const gate=createAccountRequestGate();gate.setUser('qa-account');let finish,name,previews=0;
 function File(_dir,filename){name=filename;return {create:async()=>{},write:async()=>{},preview:async()=>{previews++},exists:false}}File.canPreview=async()=>true;
 const callback=new Function('session','requestGateRef','iabsPdfCacheCleanupRef','openCompletedOfferPdfPreview','supabase','downloadIabsProfile','iabsOptions','File','Paths','return ('+arrow('openMyIabsPdf')+');')({user:{id:'qa-account'},access_token:'fictional'},{current:gate},{current:Promise.resolve(true)},openCompletedOfferPdf,{},()=>new Promise(r=>{finish=r}),()=>({}),File,{cache:{uri:'file:///cache/'}});
 const pending=callback({id:'qa'});await new Promise(r=>setImmediate(r));gate.setUser(null);gate.setUser('qa-account');finish(bytes);await assert.rejects(pending,/account changed/);assert.equal(previews,0);assert.equal(name,undefined);
});
