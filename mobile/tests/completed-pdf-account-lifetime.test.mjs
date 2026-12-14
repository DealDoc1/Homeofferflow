import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createAccountRequestGate} from '../src/data/account-request-gate.mjs';
import {createNativePdfOutput} from '../src/api/native-pdf-output.mjs';
import {openCompletedOfferPdf} from '../src/api/completed-offer-pdf-preview.mjs';

const app = await readFile(new URL('../App.jsx', import.meta.url),'utf8');
const start = app.indexOf('const openCompletedOfferPdf = useCallback(');
const end = app.indexOf('}, [session?.access_token, session?.user?.id]);',start);
assert.ok(start >= 0 && end > start);
const arrow = app.slice(start+'const openCompletedOfferPdf = useCallback('.length,end+1);

function callback(gate,download,cleanup=Promise.resolve(true)){
 const events=[];
 const file={uri:'file:///private/cache/offer.pdf',exists:false,create:async()=>{file.exists=true;events.push('create');},
  write:async()=>events.push('write'),delete:async()=>{file.exists=false;events.push('delete');},
  preview:async()=>events.push('preview')};
 function File(){return file;}
 File.canPreview=async()=>true;
 const open=new Function('session','requestGateRef','completedOfferPdfCacheCleanupRef','openCompletedOfferPdfPreview',
  'supabase','downloadCompletedOfferPdf','File','Paths','nativePdfOutput','return ('+arrow+');')(
  {user:{id:'account-a'},access_token:'fictional'}, {current:gate},{current:cleanup},
  openCompletedOfferPdf,{auth:{}},download,File,{cache:'fictional'},createNativePdfOutput({File,Print:{printAsync:async()=>events.push('print')},Sharing:{isAvailableAsync:async()=>true,shareAsync:async()=>events.push('share')}}));
 return {open,events,file};
}

test('actual app PDF callback refuses an old download after same-account sign-out/sign-in',async()=>{
 const gate=createAccountRequestGate();gate.setUser('account-a');
 let finish;const download=new Promise(resolve=>{finish=resolve;});
 const f=callback(gate,async()=>download);
 const opening=f.open({id:'qa-offer'});await Promise.resolve();await Promise.resolve();
 gate.setUser(null);gate.setUser('account-a');
 finish(new Uint8Array([37,80,68,70,45]));
 await assert.rejects(opening,/account changed|Sign in again/);
 assert.deepEqual(f.events,[]);
});

test('actual app PDF callback refuses a previous session while cache cleanup finishes',async()=>{
 const gate=createAccountRequestGate();gate.setUser('account-a');
 let finish;const cleanup=new Promise(resolve=>{finish=resolve;});
 let downloads=0;const f=callback(gate,async()=>{downloads++;return new Uint8Array([37,80,68,70,45]);},cleanup);
 const opening=f.open({id:'qa-offer'});
 gate.setUser('account-b');gate.setUser('account-a');finish(true);
 await assert.rejects(opening,/account changed|Sign in again/);
 assert.equal(downloads,0);assert.deepEqual(f.events,[]);
});

test('ordinary same-account refresh does not invalidate a pending PDF',async()=>{
 const gate=createAccountRequestGate();gate.setUser('account-a');
 let finish;const download=new Promise(resolve=>{finish=resolve;});
 const f=callback(gate,async()=>download);
 const opening=f.open({id:'qa-offer'});await Promise.resolve();await Promise.resolve();
 gate.begin('account-a');gate.setUser('account-a');
 finish(new Uint8Array([37,80,68,70,45]));
 await opening;assert.deepEqual(f.events,['create','write','preview']);
});

test('completed print/share use the same real account-bound download and native file pipeline',async()=>{
 for(const action of ['print','share']){const gate=createAccountRequestGate();gate.setUser('account-a');const f=callback(gate,async()=>new Uint8Array([37,80,68,70,45]));await f.open({id:'qa-offer'},{action});assert.deepEqual(f.events,['create','write',action]);assert.equal(f.file.exists,true);}
});
test('completed print/share never open a device dialog for a download from a previous account epoch',async()=>{
 for(const action of ['print','share']){const gate=createAccountRequestGate();gate.setUser('account-a');let resolve;const pending=new Promise(r=>resolve=r),f=callback(gate,()=>pending),opening=f.open({id:'qa-offer'},{action});await Promise.resolve();await Promise.resolve();gate.setUser(null);gate.setUser('account-a');resolve(new Uint8Array([37,80,68,70,45]));await assert.rejects(opening,/account changed|Sign in again/);assert.deepEqual(f.events,[]);}
});
