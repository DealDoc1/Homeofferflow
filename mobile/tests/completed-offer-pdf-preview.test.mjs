import assert from 'node:assert/strict';
import test from 'node:test';
import { clearCompletedOfferPdfCache, openCompletedOfferPdf } from '../src/api/completed-offer-pdf-preview.mjs';

function fixture(overrides = {}) {
  const events = [];
  const file = {
    exists: false,
    create: async options => { events.push(['create', options]); file.exists = true; },
    write: async bytes => { events.push(['write', Array.from(bytes)]); },
    delete: async () => { events.push(['delete']); file.exists = false; }
  };
  return {
    events,
    file,
    args: {
      accessToken: 'owner-token', offerId: 'offer-123',
      downloadPdf: async input => { events.push(['download', input]); return new Uint8Array([37, 80, 68, 70, 45]); },
      isAccountCurrent: () => true,
      createTemporaryFile: async () => { events.push(['file']); return file; },
      canPreviewFile: async () => { events.push(['canPreview']); return true; },
      previewFile: async received => { events.push(['preview', received === file]); },
      ...overrides
    }
  };
}

test('downloads, previews, and keeps one generic cache file available to the native viewer', async () => {
  const f = fixture();
  await openCompletedOfferPdf(f.args);
  assert.deepEqual(f.events, [
    ['download', { accessToken: 'owner-token', offerId: 'offer-123' }],
    ['file'], ['create', { overwrite: true }], ['write', [37, 80, 68, 70, 45]],
    ['canPreview'], ['preview', true]
  ]);
  assert.equal(f.file.exists, true);
});

test('prevents overlapping offer previews from overwriting the shared cache file', async () => {
  let releaseDownload;
  const downloadGate = new Promise(resolve => { releaseDownload = resolve; });
  const first = fixture({
    downloadPdf: async input => {
      first.events.push(['download', input]);
      await downloadGate;
      return new Uint8Array([37, 80, 68, 70, 45]);
    }
  });
  const second = fixture({ offerId: 'offer-456' });

  const firstPreview = openCompletedOfferPdf(first.args);
  await Promise.resolve();
  await assert.rejects(openCompletedOfferPdf(second.args), /Another completed offer PDF is already opening/);
  assert.deepEqual(second.events, []);

  releaseDownload();
  await firstPreview;
  await openCompletedOfferPdf(second.args);
  assert.ok(second.events.some(([name]) => name === 'preview'));
});

test('never creates a local file when the account changes during download', async () => {
  let current = true;
  const f = fixture({
    downloadPdf: async () => { current = false; return new Uint8Array([37, 80, 68, 70, 45]); },
    isAccountCurrent: () => current
  });
  await assert.rejects(openCompletedOfferPdf(f.args), /account changed before the completed PDF opened/);
  assert.equal(f.events.some(([name]) => name === 'file'), false);
  assert.equal(f.events.some(([name]) => name === 'preview'), false);
});

test('cleans the temporary file when there is no compatible PDF viewer', async () => {
  const f = fixture({ canPreviewFile: async () => false });
  await assert.rejects(openCompletedOfferPdf(f.args), /PDF viewer is not available/);
  assert.equal(f.events.some(([name]) => name === 'delete'), true);
  assert.equal(f.file.exists, false);
});

test('cleans the temporary file after viewer failure and preserves the viewer error', async () => {
  const f = fixture({ previewFile: async () => { throw new Error('viewer failed'); } });
  await assert.rejects(openCompletedOfferPdf(f.args), /viewer failed/);
  assert.equal(f.events.some(([name]) => name === 'delete'), true);
  assert.equal(f.file.exists, false);
});

test('rechecks the account after viewer capability detection before opening the PDF', async () => {
  let current = true;
  const f = fixture({
    isAccountCurrent: () => current,
    canPreviewFile: async () => { current = false; return true; }
  });
  await assert.rejects(openCompletedOfferPdf(f.args), /account changed before the completed PDF opened/);
  assert.equal(f.events.some(([name]) => name === 'preview'), false);
  assert.equal(f.events.some(([name]) => name === 'delete'), true);
  assert.equal(f.file.exists, false);
});

test('clears an existing cached offer PDF on account change and treats missing files as cleared', async () => {
  let deleted = 0;
  const file = {exists:true, delete:async()=>{deleted += 1; file.exists=false;}};
  const existing = await clearCompletedOfferPdfCache(async () => file);
  const missing = await clearCompletedOfferPdfCache(async () => ({ exists: false, delete: async () => { deleted += 1; } }));
  assert.equal(existing, true);
  assert.equal(missing, true);
  assert.equal(deleted, 1);
});

test('reports cache cleanup failure so a PDF from the prior account cannot be opened', async () => {
  assert.equal(await clearCompletedOfferPdfCache(async () => ({ exists: true, delete: async () => { throw new Error('private file error'); } })), false);
  assert.equal(await clearCompletedOfferPdfCache(null), false);
});

test('requires an authenticated owner and all preview adapters before download', async () => {
  const f = fixture({ accessToken: '' });
  await assert.rejects(openCompletedOfferPdf(f.args), /Sign in again/);
  assert.equal(f.events.length, 0);
});

test('cleans the cache if the account changes while the native viewer opens', async () => {
  let current = true;
  const f = fixture({ isAccountCurrent: () => current,
    previewFile: async () => { current = false; } });
  await assert.rejects(openCompletedOfferPdf(f.args), /account changed/);
  assert.equal(f.file.exists, false);
  assert.equal(f.events.some(([name]) => name === 'delete'), true);
});

test('account cleanup waits for a late private write before confirming the old PDF is gone',async()=>{
 for(const deleteFails of [false,true]){
  let release,started,current=true,finished=false,cleaned=false;
  const writing=new Promise(resolve=>{started=resolve;}),wait=new Promise(resolve=>{release=resolve;});
  const f=fixture({isAccountCurrent:()=>current});
  f.file.write=async()=>{started();await wait;finished=true;f.file.exists=true;};
  f.file.delete=async()=>{if(finished&&deleteFails)throw Error('private cleanup failed');f.file.exists=false;};
  const opening=openCompletedOfferPdf(f.args).catch(error=>error);await writing;current=false;
  const cleanup=clearCompletedOfferPdfCache(()=>f.file).then(result=>{cleaned=true;return result;});
  await new Promise(resolve=>setImmediate(resolve));const early=cleaned;release();assert.match((await opening).message,/account changed/);
  const cleared=await cleanup;assert.equal(early,false,'cleanup cannot finish before the in-flight write');assert.equal(cleared,!deleteFails);assert.equal(f.file.exists,deleteFails);
 }
});
test('cleanup fails closed when deletion resolves but a private file still exists',async()=>{
 assert.equal(await clearCompletedOfferPdfCache(()=>({exists:true,delete:async()=>{}})),false);
});

test('new private output cannot start while cleanup deletion is pending and resumes after observed absence',async()=>{
 let release,started;const wait=new Promise(resolve=>{release=resolve;}),deleting=new Promise(resolve=>{started=resolve;});
 const file={exists:true,delete:async()=>{started();await wait;file.exists=false;}};
 const cleanup=clearCompletedOfferPdfCache(()=>file);await deleting;
 const f=fixture();await assert.rejects(openCompletedOfferPdf(f.args),/cleanup is still running/);assert.equal(f.events.length,0);
 release();assert.equal(await cleanup,true);await openCompletedOfferPdf(f.args);assert.ok(f.events.some(([name])=>name==='preview'));
});
test('all concurrent account cache deletions must finish before another PDF can open',async()=>{
 let releaseA,releaseB,startedA,startedB;
 const aWait=new Promise(resolve=>{releaseA=resolve;}),bWait=new Promise(resolve=>{releaseB=resolve;});
 const aStarted=new Promise(resolve=>{startedA=resolve;}),bStarted=new Promise(resolve=>{startedB=resolve;});
 const a={exists:true,delete:async()=>{startedA();await aWait;a.exists=false;}};
 const b={exists:true,delete:async()=>{startedB();await bWait;b.exists=false;}};
 const first=clearCompletedOfferPdfCache(()=>a),second=clearCompletedOfferPdfCache(()=>b);await Promise.all([aStarted,bStarted]);
 releaseA();assert.equal(await first,true);const next=fixture();await assert.rejects(openCompletedOfferPdf(next.args),/cleanup is still running/);assert.equal(next.events.length,0);
 releaseB();assert.equal(await second,true);await openCompletedOfferPdf(next.args);
});
test('cleanup waits through native presentation and prevents a late account-changed result',async()=>{
 let release,started,current=true,cleaned=false;const wait=new Promise(resolve=>{release=resolve;}),presenting=new Promise(resolve=>{started=resolve;});
 const f=fixture({isAccountCurrent:()=>current,previewFile:async()=>{started();await wait;}});const opening=openCompletedOfferPdf(f.args).catch(error=>error);await presenting;current=false;
 const cleanup=clearCompletedOfferPdfCache(()=>f.file).then(value=>{cleaned=true;return value;});await new Promise(resolve=>setImmediate(resolve));assert.equal(cleaned,false);
 release();assert.match((await opening).message,/account changed/);assert.equal(await cleanup,true);assert.equal(f.file.exists,false);
});
test('missing cleanup adapters fail closed, confirmed absence after a competing deletion succeeds, and the lane always releases',async()=>{
 assert.equal(await clearCompletedOfferPdfCache(()=>null),false);assert.equal(await clearCompletedOfferPdfCache(()=>({})),false);
 const file={exists:true,delete:async()=>{file.exists=false;throw Error('already removed');}};assert.equal(await clearCompletedOfferPdfCache(()=>file),true);
 const f=fixture();await openCompletedOfferPdf(f.args);assert.ok(f.events.some(([name])=>name==='preview'));
});
