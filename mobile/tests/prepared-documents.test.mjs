import assert from 'node:assert/strict';
import test from 'node:test';
import { loadPreparedDocuments, projectPreparedDocument, filterPreparedDocuments, downloadPreparedDocumentPdf, MAX_PREPARED_DOCUMENT_PDF_BYTES } from '../src/api/prepared-documents.mjs';
const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const DOC = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const row = changes => ({ id: DOC, form_code: 'TXR-1507', client_names: ['QA Client'], status: 'draft', updated_at: '2026-12-07', agreement_data: { privateAnswer: 'not returned' }, signing_url: 'not returned', ...changes });
const session = (id = USER, token = 'test-token') => ({ data: { session: { access_token: token, user: { id } } } });
const client = () => ({ auth: { getSession: async () => session() } });
const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const pdf = (type = 'application/pdf', bytes = [37, 80, 68, 70, 45, 10]) => ({ ok: true, status: 200, headers: { get: () => type }, arrayBuffer: async () => new Uint8Array(bytes).buffer });
const page = (rows = [row()], pagination = { hasMore: false, nextOffset: null }) => ({ agreements: rows, pagination });

test('all-history search preserves owner transport and page offset with exact server echo',async()=>{
 let url;const result=await loadPreparedDocuments(client(),USER,100,{search:'  José TXR1507  ',fetchImpl:async input=>{url=new URL(input);return response({...page(),documentSearchVersion:1,search:'José TXR1507'});}});
 assert.equal(url.searchParams.get('search'),'José TXR1507');assert.equal(url.searchParams.get('offset'),'100');assert.equal(result.documents.length,1);
 for(const body of [page(),{...page(),documentSearchVersion:2,search:'José TXR1507'},{...page(),documentSearchVersion:1,search:'another client'}])await assert.rejects(loadPreparedDocuments(client(),USER,0,{search:'José TXR1507',fetchImpl:async()=>response(body)}),/Searching all saved forms is not available/);
});

test('invalid all-history search stops before requesting documents',()=>{
 for(const search of ['',4,'a'.repeat(201)])assert.throws(()=>loadPreparedDocuments(client(),USER,0,{search,fetchImpl:()=>{throw Error('Must not request');}}),/Search by client name/);
});

test('document history uses the bounded existing GET contract and strips private answers and links', async () => {
  let requested;
  const result = await loadPreparedDocuments(client(), USER, 100, { fetchImpl: async (url, options) => { requested = { url: new URL(url), options }; return response(page()); } });
  assert.equal(requested.url.searchParams.get('scope'), 'standalone_agreements');
  assert.equal(requested.url.searchParams.get('offset'), '100');
  assert.equal(requested.options.method, 'GET');
  assert.equal(requested.options.headers.Authorization, 'Bearer test-token');
  assert.equal(result.documents[0].pdfKind, 'draft');
  assert.doesNotMatch(JSON.stringify(result), /not returned|agreement_data|signing_url/);
});

test('malformed or stalled pagination never looks like an empty completed history', async () => {
  for (const body of [page([], { hasMore: true, nextOffset: 0 }), page([row()], { hasMore: true, nextOffset: -1 }), page([row()], { hasMore: false, nextOffset: 1 }), page(Array.from({ length: 101 }, () => row())), { agreements: null }, page([null])]) {
    await assert.rejects(loadPreparedDocuments(client(), USER, 0, { fetchImpl: async () => response(body) }), /could not be loaded/);
  }
  assert.throws(() => loadPreparedDocuments(client(), USER, -1));
  assert.throws(() => loadPreparedDocuments(client(), USER, 1.5));
});

test('partial signing cannot expose a completed-PDF action and a sent record cannot become a draft preview', () => {
  assert.equal(projectPreparedDocument(row({ status: 'sent', signwell_status: 'partially_signed', signwell_document_id: 'provider-id' })).pdfKind, null);
  assert.equal(projectPreparedDocument(row({ status: 'draft', signwell_document_id: 'provider-id' })).pdfKind, null);
  assert.equal(projectPreparedDocument(row({ status: 'signed' })).pdfKind, 'completed');
  assert.equal(projectPreparedDocument(row({ status: 'unknown future status' })).status, 'Status unavailable');
});

test('search keeps all terms within one loaded document and preserves Unicode client names', () => {
  const first = projectPreparedDocument(row({ client_names: ['李 Buyer'], status: 'signed' }));
  const second = projectPreparedDocument(row({ id: OTHER, client_names: ['Other Client'], form_code: 'TXR-1506' }));
  assert.equal(filterPreparedDocuments([first, second], '李 1507 signed').length, 1);
  assert.equal(filterPreparedDocuments([first, second], '李 1506').length, 0);
  assert.equal(filterPreparedDocuments([first, second], '').length, 2);
});

test('account changes during history body loading discard old account documents', async () => {
  let current = USER;
  await assert.rejects(loadPreparedDocuments({ auth: { getSession: async () => session(current) } }, USER, 0, { fetchImpl: async () => ({ ok: true, status: 200, json: async () => { current = OTHER; return page(); } }) }), { code: 'account_changed' });
});

test('same-account session recovery preserves the history offset', async () => {
  const c = client(); c.auth.refreshSession = async () => session(USER, 'new-token');
  const calls = [];
  await loadPreparedDocuments(c, USER, 100, { fetchImpl: async (url, options) => { calls.push({ url, options }); return calls.length === 1 ? response({}, 401) : response(page()); } });
  assert.equal(calls[0].url, calls[1].url);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer new-token');
});

test('draft preview GET and completed download POST use their existing endpoints without sending anything', async () => {
  for (const kind of ['draft', 'completed']) {
    let call;
    const result = await downloadPreparedDocumentPdf(client(), USER, { id: DOC, pdfKind: kind }, { fetchImpl: async (url, request) => { call = { url: new URL(url), request }; return pdf(); } });
    assert.equal(result[0], 37);
    if (kind === 'draft') {
      assert.equal(call.url.searchParams.get('preview_agreement'), DOC); assert.equal(call.request.method, 'GET'); assert.equal(call.request.body, undefined);
    } else {
      assert.equal(call.url.pathname, '/api/signwell-status');
      assert.deepEqual(JSON.parse(call.request.body), { agreementId: DOC, action: 'download_completed_pdf' });
    }
  }
});

test('PDF byte and MIME validation rejects HTML, fake PDFs and prefix-confusable media types', async () => {
  for (const result of [pdf('text/html'), pdf('application/pdf', [60, 104, 116, 109, 108]), pdf('application/pdf-malicious')]) {
    await assert.rejects(downloadPreparedDocumentPdf(client(), USER, { id: DOC, pdfKind: 'draft' }, { fetchImpl: async () => result }), /could not be opened/);
  }
  const result = await downloadPreparedDocumentPdf(client(), USER, { id: DOC, pdfKind: 'draft' }, { fetchImpl: async () => pdf('Application/PDF; charset=binary') });
  assert.equal(result.length, 6);
});

test('PDF body completion after account switch is rejected', async () => {
  let current = USER;
  await assert.rejects(downloadPreparedDocumentPdf({ auth: { getSession: async () => session(current) } }, USER, { id: DOC, pdfKind: 'completed' }, { fetchImpl: async () => ({ ...pdf(), arrayBuffer: async () => { current = OTHER; return new Uint8Array([37, 80, 68, 70, 45]).buffer; } }) }), { code: 'account_changed' });
});

test('deadline bounds hung auth and PDF bodies, and server errors remain private', async () => {
  const never = () => new Promise(() => {});
  await assert.rejects(loadPreparedDocuments({ auth: { getSession: never } }, USER, 0, { timeoutMs: 5 }), /could not be loaded/);
  await assert.rejects(downloadPreparedDocumentPdf(client(), USER, { id: DOC, pdfKind: 'draft' }, { timeoutMs: 5, fetchImpl: async () => ({ ...pdf(), arrayBuffer: never }) }), /could not be opened/);
  await assert.rejects(loadPreparedDocuments(client(), USER, 0, { fetchImpl: async () => response({ error: 'private source URL' }, 503) }), error => !error.message.includes('private'));
});

test('unsupported document action, bad IDs and insecure origins never request private files', async () => {
  assert.throws(() => downloadPreparedDocumentPdf(client(), USER, { id: DOC, pdfKind: 'send' }));
  assert.throws(() => downloadPreparedDocumentPdf(client(), USER, { id: '../other', pdfKind: 'draft' }));
  await assert.rejects(loadPreparedDocuments(client(), USER, 0, { apiBaseUrl: 'http://example.test', fetchImpl: async () => assert.fail('must not request') }));
});

const download = (result, options = {}, c = client()) => downloadPreparedDocumentPdf(c, USER, {id:DOC,pdfKind:'draft'}, {...options,fetchImpl:async()=>result});
const pdfHeaders = length => ({get:key=>key.toLowerCase()==='content-type'?'application/pdf':key.toLowerCase()==='content-length'?length:null});
const deferred = () => {let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};

test('oversized advertised PDFs are refused before reading the body', async () => {
  let reads=0;
  await assert.rejects(download({...pdf(),headers:pdfHeaders(String(MAX_PREPARED_DOCUMENT_PDF_BYTES+1)),arrayBuffer:async()=>{reads++;throw Error('must not read');}}),/could not be opened/);
  assert.equal(reads,0);
});

test('fallback bodies enforce actual size and erase invalid or oversized document bytes', async () => {
  for(const value of [new Uint8Array(MAX_PREPARED_DOCUMENT_PDF_BYTES+1).fill(65),new Uint8Array([60,104,116,109,108])]){
    await assert.rejects(download({...pdf(),headers:pdfHeaders('5'),arrayBuffer:async()=>value.buffer}),/could not be opened/);
    assert.ok(value.every(byte=>byte===0));
  }
  const boundary=new Uint8Array(MAX_PREPARED_DOCUMENT_PDF_BYTES);boundary.set([37,80,68,70,45]);
  const result=await download({...pdf(),headers:pdfHeaders(null),arrayBuffer:async()=>boundary.buffer});
  assert.equal(result.length,MAX_PREPARED_DOCUMENT_PDF_BYTES);assert.equal(result[0],37);result.fill(0);
});

test('account switch erases the downloaded PDF before rejection',async()=>{
  let current=USER;const value=new Uint8Array([37,80,68,70,45]);
  await assert.rejects(download({...pdf(),arrayBuffer:async()=>{current=OTHER;return value.buffer;}},{},{auth:{getSession:async()=>session(current)}}),{code:'account_changed'});
  assert.deepEqual([...value],[0,0,0,0,0]);
});

test('a body arriving after timeout is erased without returning or reopening it',async()=>{
  const pending=deferred(),value=new Uint8Array([37,80,68,70,45]);
  await assert.rejects(download({...pdf(),arrayBuffer:()=>pending.promise},{timeoutMs:5}),/could not be opened/);
  pending.resolve(value.buffer);await new Promise(resolve=>setImmediate(resolve));
  assert.ok(value.every(byte=>byte===0));
});

test('timeout erases an already downloaded PDF while final authentication is stalled',async()=>{
  const pending=deferred(),value=new Uint8Array([37,80,68,70,45]);let checks=0;
  const c={auth:{getSession:()=>++checks===1?Promise.resolve(session()):pending.promise}};
  await assert.rejects(download({...pdf(),arrayBuffer:async()=>value.buffer},{timeoutMs:5},c),/could not be opened/);
  assert.ok(value.every(byte=>byte===0));pending.resolve(session());
});

test('streamed PDFs keep delivered bytes while clearing temporary chunks',async()=>{
  const first=new Uint8Array([37,80]),second=new Uint8Array([68,70,45,10]);let reads=0,releases=0;
  const result=await download({...pdf(),headers:pdfHeaders(null),body:{getReader:()=>({read:async()=>reads++===0?{value:first,done:false}:reads===2?{value:second,done:false}:{done:true},cancel:async()=>assert.fail('successful stream should not cancel'),releaseLock:()=>releases++})},arrayBuffer:async()=>assert.fail('stream should not buffer body twice')});
  assert.deepEqual([...result],[37,80,68,70,45,10]);assert.ok(first.every(byte=>byte===0));assert.ok(second.every(byte=>byte===0));assert.equal(releases,1);result.fill(0);
});

test('oversized streams stop at the boundary, cancel the reader and erase every chunk',async()=>{
  const first=new Uint8Array(MAX_PREPARED_DOCUMENT_PDF_BYTES).fill(65),extra=new Uint8Array([66]);let reads=0,cancels=0,releases=0;
  await assert.rejects(download({...pdf(),headers:pdfHeaders(null),body:{getReader:()=>({read:async()=>++reads===1?{value:first,done:false}:{value:extra,done:false},cancel:async()=>{cancels++;},releaseLock:()=>releases++})}}),/could not be opened/);
  assert.equal(reads,2);assert.equal(cancels,1);assert.equal(releases,1);assert.ok(first.every(byte=>byte===0));assert.equal(extra[0],0);
});

test('timeout cancels stalled streams and clears chunks already received',async()=>{
  const first=new Uint8Array([37,80,68,70,45]),pending=deferred();let reads=0,cancels=0;
  await assert.rejects(download({...pdf(),headers:pdfHeaders(null),body:{getReader:()=>({read:()=>++reads===1?Promise.resolve({value:first,done:false}):pending.promise,cancel:async()=>{cancels++;},releaseLock:()=>{}})}},{timeoutMs:5}),/could not be opened/);
  assert.ok(first.every(byte=>byte===0));assert.equal(cancels,1);
  const late=new Uint8Array([65]);pending.resolve({value:late,done:false});await new Promise(resolve=>setImmediate(resolve));assert.equal(late[0],0);
});
