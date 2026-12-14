import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAccountRequestGate } from '../src/data/account-request-gate.mjs';
import {createNativePdfOutput} from '../src/api/native-pdf-output.mjs';
import { openCompletedOfferPdf } from '../src/api/completed-offer-pdf-preview.mjs';
const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const start = app.indexOf('const openPreparedDocumentPdf = useCallback(');
const end = app.indexOf('}, [session?.access_token, session?.user?.id]);', start);
const arrow = app.slice(start + 'const openPreparedDocumentPdf = useCallback('.length, end + 1);
function callback(gate, download, cleanup = Promise.resolve(true), {printAvailable=true,shareAvailable=true}={}) {
  const events = []; let filename;
  const file = { uri:'file:///cache/homeofferflow-prepared-document.pdf', exists: false, create: async () => { file.exists = true; events.push('create'); }, write: async () => events.push('write'), delete: async () => { file.exists = false; events.push('delete'); }, preview: async () => events.push('preview') };
  function File(_, name) { filename = name; return file; } File.canPreview = async () => true;
  const nativePdfOutput=createNativePdfOutput({File,Print:printAvailable?{printAsync:async options=>{assert.equal(options.uri,file.uri);events.push('print');}}:{},Sharing:{isAvailableAsync:async()=>shareAvailable,shareAsync:async uri=>{assert.equal(uri,file.uri);events.push('share');}}});
  const open = new Function('session', 'requestGateRef', 'preparedDocumentPdfCacheCleanupRef', 'openCompletedOfferPdfPreview', 'supabase', 'downloadPreparedDocumentPdf', 'File', 'Paths', 'nativePdfOutput', 'return (' + arrow + ');')({ user: { id: 'account-a' }, access_token: 'fictional' }, { current: gate }, { current: cleanup }, openCompletedOfferPdf, { auth: {} }, download, File, { cache: 'fictional' }, nativePdfOutput);
  return { open, events, filename: () => filename };
}
test('actual prepared PDF callback uses a separate generic private cache and native preview', async () => {
  const gate = createAccountRequestGate(); gate.setUser('account-a');
  const f = callback(gate, async () => new Uint8Array([37, 80, 68, 70, 45]));
  await f.open({ id: 'private-document', pdfKind: 'draft' });
  assert.equal(f.filename(), 'homeofferflow-prepared-document.pdf');
  assert.deepEqual(f.events, ['create', 'write', 'preview']);
});
test('same-account sign-out/sign-in cannot present an old prepared-document download', async () => {
  const gate = createAccountRequestGate(); gate.setUser('account-a'); let finish;
  const f = callback(gate, () => new Promise(resolve => { finish = resolve; }));
  const opening = f.open({ id: 'private-document', pdfKind: 'completed' });
  await new Promise(resolve => setImmediate(resolve));
  gate.setUser(null); gate.setUser('account-a'); finish(new Uint8Array([37, 80, 68, 70, 45]));
  await assert.rejects(opening, /account changed|Sign in again/); assert.deepEqual(f.events, []);
});
test('previous prepared-file cleanup failure blocks download and native presentation', async () => {
  const gate = createAccountRequestGate(); gate.setUser('account-a'); let calls = 0;
  const f = callback(gate, async () => { calls++; }, Promise.resolve(false));
  await assert.rejects(f.open({ id: 'private-document', pdfKind: 'draft' }), /cleared securely/);
  assert.equal(calls, 0); assert.deepEqual(f.events, []);
});

test('actual prepared callback sends exact private PDF to print/share while preserving draft/completed download selection',async()=>{for(const pdfKind of ['draft','completed'])for(const action of ['print','share']){const gate=createAccountRequestGate();gate.setUser('account-a');let row;const f=callback(gate,async(_,owner,document)=>{assert.equal(owner,'account-a');row=document;return new Uint8Array([37,80,68,70,45]);});const document={id:'private-document',pdfKind};assert.deepEqual(await f.open(document,{action}),{dialogOpened:true,action});assert.equal(row,document);assert.deepEqual(f.events,['create','write',action]);}});
test('leaving Saved forms while downloading prevents Print/Share presentation',async()=>{for(const action of ['print','share']){const gate=createAccountRequestGate();gate.setUser('account-a');let current=true,finish;const f=callback(gate,()=>new Promise(resolve=>{finish=resolve;}));const opening=f.open({id:'private-document',pdfKind:'draft'},{action,isScreenCurrent:()=>current});await new Promise(resolve=>setImmediate(resolve));current=false;finish(new Uint8Array([37,80,68,70,45]));await assert.rejects(opening,/account changed|Sign in/);assert.deepEqual(f.events,[]);}});
test('unknown output actions cannot download a private form',async()=>{const gate=createAccountRequestGate();gate.setUser('account-a');let count=0;const f=callback(gate,async()=>{count++;});await assert.rejects(f.open({id:'private-document',pdfKind:'draft'},{action:'email'}),/Choose Open/);assert.equal(count,0);});

test('unavailable output options use the right device message and clear incomplete private files',async()=>{for(const action of ['print','share']){const gate=createAccountRequestGate();gate.setUser('account-a');const f=callback(gate,async()=>new Uint8Array([37,80,68,70,45]),Promise.resolve(true),{printAvailable:false,shareAvailable:false});await assert.rejects(f.open({id:'private-document',pdfKind:'draft'},{action}),action==='print'?/Printing is unavailable/:/Sharing is unavailable/);assert.deepEqual(f.events,['create','write','delete']);}});
