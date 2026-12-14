import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfferDocumentPicker} from '../src/interview/native-offer-document-picker.mjs';
const pdf=()=>new TextEncoder().encode('%PDF-1.7\nQA'),uri='file:///cache/DocumentPicker/qa.pdf';
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(overrides={}){
 const files=new Map([[uri,{bytes:pdf(),exists:true}]]),constructed=[],deleted=[],calls=[];
 class File{constructor(value){constructed.push(value);this.uri=value;this.record=files.get(value);if(!this.record)throw Error('missing file');}get exists(){return this.record.exists;}get size(){return this.record.size??this.record.bytes.length;}async bytes(){return this.record.read?this.record.read():new Uint8Array(this.record.bytes);}async delete(){if(this.record.failDelete)throw Error('private path');this.record.exists=false;deleted.push(this.uri);}}
 class Directory{constructor(){this.uri='file:///cache/DocumentPicker';}}
 const DocumentPicker={getDocumentAsync:async options=>{calls.push(options);return {canceled:false,assets:[{uri,name:'QA.pdf',mimeType:'application/pdf'}]};},...overrides.DocumentPicker};
 const {DocumentPicker:ignored,...rest}=overrides;const picker=createOfferDocumentPicker({DocumentPicker,File,Directory,Paths:{cache:'cache'},...rest});return {files,constructed,deleted,calls,DocumentPicker,picker};
}
test('native picker uses cached PDF copies, validates actual bytes and deletes only its own copy',async()=>{
 const f=fixture(),original=new Uint8Array(f.files.get(uri).bytes),selected=await f.picker.choose({fieldId:'uploadedDisclosureDocs'});assert.deepEqual(selected,[{name:'QA.pdf',mimeType:'application/pdf',bytes:original}]);assert.deepEqual(f.calls,[{type:'application/pdf',multiple:true,copyToCacheDirectory:true}]);assert.deepEqual(f.deleted,[uri]);assert.deepEqual(f.files.get(uri).bytes,original);
});
test('cancelling the OS picker returns no attachment and lead selection is single-file',async()=>{
 const f=fixture({DocumentPicker:{getDocumentAsync:async()=>({canceled:true,assets:[]})}});assert.equal(await f.picker.choose({fieldId:'leadDisclosureUpload'}),null);assert.equal(f.constructed.length,0);await assert.rejects(f.picker.choose({fieldId:'unknown'}));
 const other=fixture();await other.picker.choose({fieldId:'leadDisclosureUpload'});assert.equal(other.calls[0].multiple,false);
});
test('external originals, sibling paths and encoded traversal cannot be opened or deleted',async()=>{
 for(const path of ['file:///originals/client.pdf','file:///cache/DocumentPickerEvil/qa.pdf','file:///cache/DocumentPicker/../outside.pdf','file:///cache/DocumentPicker/%2e%2e/outside.pdf','file:///cache/DocumentPicker/x%2f..%2foutside.pdf','https://evil.invalid/private.pdf']){const f=fixture({DocumentPicker:{getDocumentAsync:async()=>({assets:[{uri:path,name:'QA.pdf'}]})}});await assert.rejects(f.picker.choose({fieldId:'uploadedDisclosureDocs'}));assert.equal(f.constructed.length,0);assert.equal(f.deleted.length,0);}
});
test('invalid file content and dishonest size metadata fail and still clean cached copies',async()=>{
 for(const invalid of [{bytes:new Uint8Array([1,2,3,4,5])},{size:2097153},{size:10}]){const f=fixture();Object.assign(f.files.get(uri),invalid);await assert.rejects(f.picker.choose({fieldId:'uploadedDisclosureDocs'}));assert.deepEqual(f.deleted,[uri]);}
});
test('mixed invalid assets cannot leave an earlier valid cached PDF behind',async()=>{
 const f=fixture({DocumentPicker:{getDocumentAsync:async()=>({assets:[{uri,name:'QA.pdf'},{uri:'file:///originals/client.pdf',name:'Other.pdf'}]})}});await assert.rejects(f.picker.choose({fieldId:'uploadedDisclosureDocs'}));assert.deepEqual(f.deleted,[uri]);
});
test('account changes during a file read prevent inclusion and erase the read buffer',async()=>{
 const gate=deferred(),f=fixture();let current=true;const buffer=pdf();f.files.get(uri).read=async()=>{await gate.promise;return buffer;};const pending=f.picker.choose({fieldId:'uploadedDisclosureDocs',isCurrent:()=>current});await new Promise(r=>setTimeout(r,0));current=false;gate.resolve();await assert.rejects(pending,{code:'account_changed'});assert.ok(buffer.every(value=>value===0));assert.deepEqual(f.deleted,[uri]);
});
test('cleanup failure blocks further pickers until the previous private copy is cleared',async()=>{
 const f=fixture();f.files.get(uri).failDelete=true;await assert.rejects(f.picker.choose({fieldId:'uploadedDisclosureDocs'}),/temporary PDF copy/);assert.equal(f.calls.length,1);await assert.rejects(f.picker.choose({fieldId:'uploadedDisclosureDocs'}),/temporary PDF copy/);assert.equal(f.calls.length,1);f.files.get(uri).failDelete=false;f.DocumentPicker.getDocumentAsync=async()=>({canceled:true});assert.equal(await f.picker.choose({fieldId:'uploadedDisclosureDocs'}),null);assert.equal(f.files.get(uri).exists,false);
});
test('timeout retains the dialog lock and cleans late assets before another picker can start',async()=>{
 const gate=deferred(),f=fixture({timeoutMs:5,DocumentPicker:{getDocumentAsync:()=>gate.promise}});await assert.rejects(f.picker.choose({fieldId:'uploadedDisclosureDocs'}),/took too long/);await assert.rejects(f.picker.choose({fieldId:'uploadedDisclosureDocs'}),/still open/);gate.resolve({assets:[{uri,name:'QA.pdf'}]});await new Promise(r=>setTimeout(r,1));assert.deepEqual(f.deleted,[uri]);f.DocumentPicker.getDocumentAsync=async()=>({canceled:true});assert.equal(await f.picker.choose({fieldId:'uploadedDisclosureDocs'}),null);
});
test('file count and combined-byte limits prevent partial batch inclusion and clean every copy',async()=>{
 for(const count of [2,6]){const assets=Array.from({length:count},(_,i)=>({uri:`file:///cache/DocumentPicker/${i}.pdf`,name:`${i}.pdf`})),f=fixture({DocumentPicker:{getDocumentAsync:async()=>({assets})}});for(const asset of assets)f.files.set(asset.uri,{exists:true,bytes:pdf(),size:1500000,read:async()=>{const bytes=new Uint8Array(1500000);bytes.set(pdf());return bytes;}});await assert.rejects(f.picker.choose({fieldId:'uploadedDisclosureDocs'}));assert.equal(f.deleted.length,count);}
});
