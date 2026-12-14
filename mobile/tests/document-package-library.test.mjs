import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocumentPackageLibrary, packageDocumentChoice} from '../src/packages/document-package-library.mjs';
import {packageLibraryFixture} from './helpers/document-package-library-fixture.mjs';
import {createPackageFormRuntime} from '../src/packages/package-form-runtime.mjs';

test('notice selection matches existing native preparation party before a package can be created',async()=>{
 const f=packageLibraryFixture();await f.model.load();const catalog=f.model.getSnapshot().catalog;
 const runtime={createSession(){throw Error('Read-only eligibility must not open a session');}};
 const forms=createPackageFormRuntime({packageRuntime:runtime,representationRuntime:runtime,listingRuntime:runtime,consumerRuntime:runtime});
 for(const [code,party] of [['TREC-38-8','buyer'],['TREC-62-0','seller']]){
  const document=catalog.documents.find(d=>d.code===code);
  for(const transaction of ['buyer','seller','tenant','landlord']){
   const choice=packageDocumentChoice(document,transaction,catalog);
   assert.equal(choice.enabled,forms.supports(code,transaction),`${code}/${transaction}`);
   if(['buyer','seller'].includes(transaction)&&transaction!==party)assert.match(choice.note,new RegExp(`Prepare this notice in a ${party==='buyer'?'Buyer':'Seller'} package`));
  }
 }
 assert.equal(f.model.toggle('TREC-62-0'),false);
 assert.equal(f.model.toggle('TREC-38-8'),true);
 assert.equal(f.requests.length,1);
});

test('a saved selection for the other notice party remains visible and removable without silent loss',async()=>{
 const f=packageLibraryFixture();await f.model.load();const catalog=f.model.getSnapshot().catalog;
 let validations=0;
 const model=createDocumentPackageLibrary({initialSelection:{transaction:'buyer',documents:['TXR-1506','TREC-62-0']},loadCatalog:async()=>catalog,validateSelection:async()=>{validations++;throw Error('Must remove incompatible notice first');}});
 await model.load();assert.deepEqual(model.getSnapshot().selectedCodes,['TXR-1506','TREC-62-0']);
 assert.equal(await model.review(),false);assert.equal(validations,0);
 assert.equal(model.toggle('TREC-62-0'),true);assert.deepEqual(model.getSnapshot().selectedCodes,['TXR-1506']);
});

test('library preserves complete catalog and availability without selecting or validating automatically', async () => {
  const f = packageLibraryFixture(); await f.model.load(); const state = f.model.getSnapshot();
  assert.equal(state.phase, 'choosing'); assert.ok(state.catalog.documents.length > 15);
  assert.deepEqual(state.selectedCodes, []); assert.equal(f.requests.length, 1);
  const rental = state.catalog.documents.find(row => row.code === 'TXR-2008');
  assert.equal(packageDocumentChoice(rental, 'landlord', state.catalog).enabled, false);
  assert.equal(f.model.toggle('TXR-2008'), false); assert.equal(f.model.toggle('TREC-55-1'), false);
  state.catalog.documents.length = 0; assert.ok(f.model.getSnapshot().catalog.documents.length > 15);
});

test('server rejects both representation choices with useful safe guidance; changing selection invalidates review', async () => {
  const f = packageLibraryFixture(); await f.model.load(); f.model.toggle('TXR-1507'); f.model.toggle('TXR-1501');
  assert.equal(await f.model.review(), false);
  assert.equal(f.model.getSnapshot().error, 'Choose either the short or long representation agreement.');
  f.model.toggle('TXR-1501'); f.model.toggle('TXR-1506'); f.model.toggle('IABS');
  assert.equal(await f.model.review(), true); const state = f.model.getSnapshot();
  assert.equal(state.phase, 'review'); assert.deepEqual(state.selection.documents, ['TXR-1507', 'TXR-1506', 'IABS']);
  assert.equal(state.selection.combinedSigningAvailable, false);
  f.model.toggle('IABS'); assert.equal(f.model.getSnapshot().selection, null);
  assert.equal(f.model.getSnapshot().phase, 'choosing');
});

test('all transaction choices clear selection explicitly and server checks disclosure dependencies', async () => {
  const f = packageLibraryFixture(); await f.model.load(); f.model.toggle('TXR-1507');
  for (const transaction of ['seller', 'tenant', 'landlord', 'buyer']) {
    assert.equal(f.model.setTransaction(transaction), true); assert.deepEqual(f.model.getSnapshot().selectedCodes, []);
  }
  f.model.setTransaction('seller'); f.model.toggle('TREC-61-0');
  assert.equal(await f.model.review(), false); assert.match(f.model.getSnapshot().error, /Add TREC-55-1/);
  f.model.toggle('TREC-55-1'); assert.equal(await f.model.review(), true);
  assert.equal(f.requests.some(row => /save|send|prepare|create/.test(row.action)), false);
});

test('unavailable IABS is disabled and refresh never silently discards earlier selections', async () => {
  const f = packageLibraryFixture(); f.flags.iabs = 'needs_setup'; await f.model.load();
  assert.equal(f.model.toggle('IABS'), false); f.flags.iabs = 'available'; await f.model.load();
  f.model.toggle('TXR-1507'); f.model.toggle('IABS'); f.flags.iabs = 'needs_setup'; await f.model.load();
  assert.deepEqual(f.model.getSnapshot().selectedCodes, ['TXR-1507', 'IABS']);
  assert.equal(await f.model.review(), false); assert.match(f.model.getSnapshot().error, /Remove the unavailable/);
  f.model.toggle('IABS'); f.flags.removed = ['TXR-1507']; await f.model.load();
  assert.deepEqual(f.model.getSnapshot().selectedCodes, ['TXR-1507']); assert.equal(await f.model.review(), false);
  assert.equal(f.model.toggle('TXR-1507'), true);
});

test('load failure preserves search, catalog and selection while clearing validated readiness', async () => {
  const f = packageLibraryFixture(); await f.model.load(); f.model.toggle('TXR-1507'); f.model.setQuery('1507');
  await f.model.review(); f.flags.failLoad = true; assert.equal(await f.model.load(), false);
  const state = f.model.getSnapshot(); assert.equal(state.selection, null); assert.equal(state.query, '1507');
  assert.deepEqual(state.selectedCodes, ['TXR-1507']); assert.ok(state.catalog); assert.doesNotMatch(state.error, /PRIVATE/);
});

test('read and validation are single-flight and busy edits cannot change the captured selection', async () => {
  const f = packageLibraryFixture(); await f.model.load(); const catalog = f.model.getSnapshot().catalog;
  let done, calls = 0;
  const model = createDocumentPackageLibrary({loadCatalog: async () => catalog, validateSelection: input => {calls++; return new Promise(resolve => {done = () => resolve({...input, combinedSigningAvailable: false, preparationMode: 'existing_workflows'});});}});
  await model.load(); model.toggle('TXR-1507'); const pending = model.review();
  assert.equal(await model.review(), false); assert.equal(model.toggle('IABS'), false); assert.equal(model.setTransaction('seller'), false);
  done(); assert.equal(await pending, true); assert.equal(calls, 1);
});

test('account invalidation and disposal suppress late results, callbacks and snapshot data', async () => {
  for (const dispose of [false, true]) {
    let done, current = true, updates = 0;
    const model = createDocumentPackageLibrary({loadCatalog: () => new Promise(resolve => {done = resolve;}), validateSelection: async () => {}, isCurrent: () => current});
    model.subscribe(() => updates++); const pending = model.load(); const before = updates;
    if (dispose) model.dispose(); else current = false;
    done({documents: [{code: 'PRIVATE'}]}); assert.equal(await pending, false);
    assert.equal(updates, before); assert.equal(model.getSnapshot().phase, 'inactive'); assert.equal(model.getSnapshot().catalog, null);
    assert.equal(await model.continue(() => assert.fail('stale callback')), false);
  }
});

test('validated handoff is single-flight and cannot repeat after success until an explicit new review', async () => {
  const f = packageLibraryFixture(); await f.model.load(); f.model.toggle('TXR-1507'); await f.model.review();
  let done, calls = 0, captured;
  const next = selection => {calls++; captured = selection; return new Promise(resolve => {done = resolve;});};
  const pending = f.model.continue(next); assert.equal(await f.model.continue(next), false);
  done(); assert.equal(await pending, true); assert.equal(await f.model.continue(next), false);
  captured.documents.push('PRIVATE'); assert.deepEqual(f.model.getSnapshot().selectedCodes, ['TXR-1507']); assert.equal(calls, 1);
  f.model.edit(); assert.equal(await f.model.continue(next), false);
});

test('unknown validation errors cannot expose provider strings or confirm a mismatched selection', async () => {
  const f = packageLibraryFixture(); await f.model.load(); const catalog = f.model.getSnapshot().catalog;
  for (const validateSelection of [async () => {throw Object.assign(Error('PRIVATE'), {code: 'package_selection_invalid'});},
    async input => ({...input, documents: ['IABS'], combinedSigningAvailable: true, preparationMode: 'existing_workflows'})]) {
    const model = createDocumentPackageLibrary({loadCatalog: async () => catalog, validateSelection});
    await model.load(); model.toggle('TXR-1507'); assert.equal(await model.review(), false);
    assert.equal(model.getSnapshot().selection, null); assert.doesNotMatch(model.getSnapshot().error, /PRIVATE/);
  }
});

test('rejected next-screen navigation retains the reviewed library selection and can be retried', async () => {
  const f = packageLibraryFixture(); await f.model.load(); f.model.toggle('TXR-1507'); await f.model.review();
  assert.equal(await f.model.continue(() => false), false); assert.equal(f.model.getSnapshot().continued, false);
  assert.deepEqual(f.model.getSnapshot().selectedCodes, ['TXR-1507']); assert.equal(await f.model.continue(() => true), true);
});
