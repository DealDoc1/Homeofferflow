import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativePdfOutput} from '../src/api/native-pdf-output.mjs';
import {createOfferAttachmentPreview} from '../src/interview/native-offer-attachment-preview.mjs';
const uri='file:///private/cache/offer.pdf';
function fixture(change={}){
 const calls=[],file={uri,exists:true,preview:async options=>calls.push(['preview',options])};
 const output=createNativePdfOutput({File:{canPreview:async file=>{calls.push(['canPreview',file.uri]);return true;}},Print:{printAsync:async options=>calls.push(['print',options])},Sharing:{isAvailableAsync:async()=>true,shareAsync:async(...args)=>calls.push(['share',...args])},...change});return {output,file,calls};
}
test('printing passes only the original private PDF URI and never selects a printer or renders HTML',async()=>{
 const f=fixture();assert.equal(await f.output.available(f.file,'print'),true);assert.deepEqual(await f.output.open(f.file,{action:'print'}),{dialogOpened:true,action:'print'});assert.deepEqual(f.calls,[['print',{uri}]]);
});
test('sharing passes PDF type and title to a native chooser without choosing a recipient',async()=>{
 const f=fixture();assert.equal(await f.output.available(f.file,'share'),true);assert.deepEqual(await f.output.open(f.file,{action:'share',title:'Unsigned offer PDF'}),{dialogOpened:true,action:'share'});assert.deepEqual(f.calls,[['share',uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf',dialogTitle:'Unsigned offer PDF'}]]);
});
test('preview retains existing local viewer behavior and is the only action claiming opened PDF review',async()=>{
 const f=fixture();assert.equal(await f.output.available(f.file),true);assert.deepEqual(await f.output.open(f.file,{title:'Offer packet'}),{opened:true});assert.deepEqual(f.calls,[['canPreview',uri],['preview',{title:'Offer packet'}]]);
});
test('remote URLs, nonexistent files and unsupported actions cannot reach device services',async()=>{
 const f=fixture();for(const bad of [{...f.file,uri:'https://example.test/private.pdf'},{...f.file,uri:'content://other'},{...f.file,uri:'file://remote/private.pdf'},{...f.file,uri:uri+'?secret=private'},{...f.file,exists:false},{...f.file,uri:uri+'\n'}]){
  await assert.rejects(f.output.open(bad,{action:'print'}));await assert.rejects(f.output.available(bad,'share'));
 }await assert.rejects(f.output.open(f.file,{action:'send'}));assert.equal(f.calls.length,0);
});
test('missing native capability returns unavailable and native cancellation/failure is not success',async()=>{
 const f=fixture({Print:{},Sharing:{isAvailableAsync:async()=>false}});assert.equal(await f.output.available(f.file,'print'),false);assert.equal(await f.output.available(f.file,'share'),false);await assert.rejects(f.output.open(f.file,{action:'print'}));
 const g=fixture({Print:{printAsync:async()=>{throw Error('cancelled');}}});await assert.rejects(g.output.open(g.file,{action:'print'}),/cancelled/);
});
function packetFixture(){
 const state={exists:false,copy:null,calls:[],canOpen:true};class File{constructor(){this.uri=uri;}get exists(){return state.exists;}async create(){state.exists=true;}async write(bytes){state.copy=new Uint8Array(bytes);}async delete(){state.exists=false;}static async canPreview(){return true;}}
 const output={available:async(file,action)=>{state.calls.push(['available',action]);if(state.check)await state.check();return state.canOpen;},open:async(file,options)=>{state.calls.push(['open',options.action]);if(state.pause)await state.pause();return {dialogOpened:true,action:options.action};}};
 return {state,adapter:createOfferAttachmentPreview({File,Paths:{cache:'cache'},packet:true,output})};
}
const bytes=()=>new TextEncoder().encode('%PDF-1.7\nFixture signature bytes: 李\u0000\u00ff');
test('packet print/share write exact original bytes, do not claim a reviewed PDF and keep one private copy',async()=>{
 for(const action of ['print','share']){const f=packetFixture(),original=bytes(),before=new Uint8Array(original);assert.deepEqual(await f.adapter.open({bytes:original,action}),{dialogOpened:true,action});assert.deepEqual(f.state.copy,before);assert.deepEqual(original,before);assert.deepEqual(f.state.calls,[['available',action],['open',action]]);assert.equal(f.state.exists,true);await f.adapter.clear();assert.equal(f.state.exists,false);}
});
test('account changes during capability lookup prevent print/share and clear private copies',async()=>{
 for(const action of ['print','share']){const f=packetFixture();let current=true;f.state.check=async()=>{current=false;};await assert.rejects(f.adapter.open({bytes:bytes(),action,isCurrent:()=>current}),{code:'account_changed'});assert.equal(f.state.calls.some(c=>c[0]==='open'),false);assert.equal(f.state.exists,false);}
});
test('packet action lock and clear wait for an active device dialog without overwriting its file',async()=>{
 const f=packetFixture();let resolve;const gate=new Promise(r=>resolve=r);f.state.pause=()=>gate;const pending=f.adapter.open({bytes:bytes(),action:'print'});await new Promise(r=>setImmediate(r));await assert.rejects(f.adapter.open({bytes:bytes(),action:'share'}),/already opening/);const clear=f.adapter.clear();assert.equal(f.state.exists,true);resolve();await assert.rejects(pending,{code:'account_changed'});await clear;assert.equal(f.state.exists,false);
});
test('unsupported packet actions and unavailable output are rejected without native output',async()=>{
 const f=packetFixture();await assert.rejects(f.adapter.open({bytes:bytes(),action:'send'}));assert.equal(f.state.exists,false);f.state.canOpen=false;await assert.rejects(f.adapter.open({bytes:bytes(),action:'print'}),/not available/);assert.equal(f.state.calls.some(c=>c[0]==='open'),false);assert.equal(f.state.exists,false);
});
