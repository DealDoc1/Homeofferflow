import assert from 'node:assert/strict';
import test from 'node:test';
import { duplicateAgentOffer, createNativeOfferDuplicator } from '../src/api/offer-duplication.mjs';
const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const SOURCE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const REQUEST = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const COPY = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const result = () => ({ id: COPY, copiedFromOfferId: SOURCE });
const session = (id = USER, token = 'test-token') => ({ data: { session: { access_token: token, user: { id } } } });
const client = () => ({ auth: { getSession: async () => session() } });
const response = (body = { ok: true, offer: result() }, status = 201) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
function harness(copyOffer, map = new Map(), overrides = {}) {
  let generated = 0;
  const storage = { getItem: async key => map.get(key) || null, setItem: async (key, value) => { map.set(key, value); }, removeItem: async key => { map.delete(key); }, ...overrides };
  return { map, storage, generated: () => generated, duplicator: createNativeOfferDuplicator({ storage, createRequestId: () => { generated++; return REQUEST; }, copyOffer }) };
}

test('copy request posts only the server action, source and durable request ID', async () => {
  let call;
  const copy = await duplicateAgentOffer(client(), USER, SOURCE, REQUEST, { fetchImpl: async (url, options) => { call = { url, options }; return response(); } });
  assert.deepEqual(copy, result());
  assert.equal(call.options.method, 'POST');
  assert.deepEqual(JSON.parse(call.options.body), { action: 'duplicate_agent_offer', offerId: SOURCE, requestId: REQUEST });
  assert.equal(call.options.headers.Authorization, 'Bearer test-token');
  assert.ok(call.url.startsWith('https://www.homeofferflow.com/'));
});

test('same-account session refresh keeps exactly the same request ID', async () => {
  const c = client(); c.auth.refreshSession = async () => session(USER, 'refreshed-token');
  const calls = [];
  await duplicateAgentOffer(c, USER, SOURCE, REQUEST, { fetchImpl: async (_, options) => { calls.push(options); return calls.length === 1 ? response({}, 401) : response(); } });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body, calls[1].body);
  assert.equal(calls[1].headers.Authorization, 'Bearer refreshed-token');
});

test('different-account refresh cannot send the copy request with another account token', async () => {
  const c = client(); c.auth.refreshSession = async () => session(OTHER);
  let calls = 0;
  await assert.rejects(duplicateAgentOffer(c, USER, SOURCE, REQUEST, { fetchImpl: async () => { calls++; return response({}, 401); } }), { code: 'account_changed' });
  assert.equal(calls, 1);
});

test('malformed, wrong-source and same-source copy confirmations remain uncertain', async () => {
  for (const offer of [null, { id: SOURCE, copiedFromOfferId: SOURCE }, { id: COPY, copiedFromOfferId: OTHER }, { id: 'not-a-uuid', copiedFromOfferId: SOURCE }]) {
    await assert.rejects(duplicateAgentOffer(client(), USER, SOURCE, REQUEST, { fetchImpl: async () => response({ ok: true, offer }) }), /couldn’t confirm/);
  }
});

test('untrusted provider errors are not displayed and unavailable source is explained', async () => {
  await assert.rejects(duplicateAgentOffer(client(), USER, SOURCE, REQUEST, { fetchImpl: async () => response({ error: 'secret backend detail' }, 503) }), error => /recover the same draft/.test(error.message) && !error.message.includes('secret'));
  await assert.rejects(duplicateAgentOffer(client(), USER, SOURCE, REQUEST, { fetchImpl: async () => response({}, 404) }), /original offer is no longer available/);
});

test('concurrent taps coalesce and keep recovery until the confirmed copy is visible', async () => {
  let calls = 0; let finish;
  const h = harness(async (_, __, requestId) => { calls++; assert.equal([...h.map.values()][0], requestId); await new Promise(resolve => { finish = resolve; }); return result(); });
  const first = h.duplicator.duplicate({ userId: USER, offerId: SOURCE });
  const second = h.duplicator.duplicate({ userId: USER, offerId: SOURCE });
  assert.equal(first, second);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 1); assert.equal(h.generated(), 1);
  finish(); await first; assert.equal(h.map.size, 1);
  assert.equal(await h.duplicator.acknowledgeVisible({userId:USER,offerId:SOURCE,copyId:COPY}),true);assert.equal(h.map.size,0);
});

test('process restart after ambiguous server success recovers one persisted copy', async () => {
  const server = new Map(); const map = new Map();
  const fetchImpl = async (_, options) => {
    const request = JSON.parse(options.body);
    if (!server.has(request.requestId)) server.set(request.requestId, result());
    return { ok: true, status: 201, json: () => new Promise(() => {}) };
  };
  const first = harness((user, source, request) => duplicateAgentOffer(client(), user, source, request, { fetchImpl, timeoutMs: 5 }), map);
  await assert.rejects(first.duplicator.duplicate({ userId: USER, offerId: SOURCE }), /recover the same draft/);
  assert.equal(map.size, 1); assert.equal(server.size, 1);
  let recoveredId;
  const restarted = harness(async (_, __, request) => { recoveredId = request; return server.get(request); }, map);
  assert.deepEqual(await restarted.duplicator.duplicate({ userId: USER, offerId: SOURCE }), result());
  assert.equal(recoveredId, REQUEST); assert.equal(restarted.generated(), 0); assert.equal(server.size, 1); assert.equal(map.size, 1);
  assert.equal(await restarted.duplicator.acknowledgeVisible({userId:USER,offerId:SOURCE,copyId:COPY}),true);assert.equal(map.size,0);
});

test('storage failure or corrupted saved ID prevents sending any new copy request', async () => {
  let calls = 0;
  const failed = harness(async () => { calls++; }, new Map(), { setItem: async () => { throw Error('locked'); } });
  await assert.rejects(failed.duplicator.duplicate({ userId: USER, offerId: SOURCE }), /No new copy was started/);
  const corrupt = harness(async () => { calls++; }, new Map(), { getItem: async () => 'corrupt' });
  await assert.rejects(corrupt.duplicator.duplicate({ userId: USER, offerId: SOURCE }), /No new copy was started/);
  assert.equal(calls, 0);
});

test('account switch or invalid confirmation preserves the recovery ID', async () => {
  let current = true;
  const switched = harness(async () => { current = false; return result(); });
  await assert.rejects(switched.duplicator.duplicate({ userId: USER, offerId: SOURCE, isCurrent: () => current }), { code: 'account_changed' });
  assert.equal(switched.map.size, 1);
  const invalid = harness(async () => ({ id: 'wrong' }));
  await assert.rejects(invalid.duplicator.duplicate({ userId: USER, offerId: SOURCE }), /recover the same draft/);
  assert.equal(invalid.map.size, 1);
});

test('failed cleanup reuses the same confirmed copy and does not invent a new request', async () => {
  const requests = [];
  const h = harness(async (_, __, request) => { requests.push(request); return result(); }, new Map(), { removeItem: async () => { throw Error('locked'); } });
  await h.duplicator.duplicate({ userId: USER, offerId: SOURCE });
  assert.equal(await h.duplicator.acknowledgeVisible({userId:USER,offerId:SOURCE,copyId:COPY}),false);
  await h.duplicator.duplicate({ userId: USER, offerId: SOURCE });
  assert.deepEqual(requests, [REQUEST, REQUEST]); assert.equal(h.generated(), 1);
});

test('invalid identity and insecure URL never send a mutation', async () => {
  const fetchImpl = async () => assert.fail('must not send');
  await assert.rejects(duplicateAgentOffer(client(), USER, '../offer', REQUEST, { fetchImpl }));
  await assert.rejects(duplicateAgentOffer(client(), USER, SOURCE, REQUEST, { fetchImpl, apiUrl: 'http://example.test' }));
});


test('failed review/recreated handler keeps the same confirmed copy until explicit visible acknowledgement',async()=>{
 const map=new Map(),requests=[];let idCount=0;
 const make=()=>createNativeOfferDuplicator({storage:{getItem:async k=>map.get(k)||null,setItem:async(k,v)=>{map.set(k,v);},removeItem:async k=>{map.delete(k);}},createRequestId:()=>{idCount++;return REQUEST;},copyOffer:async(u,o,r)=>{requests.push(r);return result();}});
 const first=make();await first.duplicate({userId:USER,offerId:SOURCE});assert.equal(map.size,1);
 const restarted=make();await restarted.duplicate({userId:USER,offerId:SOURCE});assert.deepEqual(requests,[REQUEST,REQUEST]);assert.equal(idCount,1);
 assert.equal(await restarted.acknowledgeVisible({userId:USER,offerId:SOURCE,copyId:COPY}),true);assert.equal(map.size,0);
});

test('unconfirmed, unrelated, stale or replaced recovery references cannot be cleared',async()=>{
 const h=harness(async()=>result()),input={userId:USER,offerId:SOURCE,copyId:COPY};
 assert.equal(await h.duplicator.acknowledgeVisible(input),false);
 await h.duplicator.duplicate(input);
 assert.equal(await h.duplicator.acknowledgeVisible({...input,copyId:OTHER}),false);
 assert.equal(await h.duplicator.acknowledgeVisible({...input,isCurrent:()=>false}),false);
 assert.equal(await h.duplicator.acknowledgeVisible({...input,userId:OTHER}),false);
 h.map.set(`hof.copy.${USER}.${SOURCE}`,OTHER);assert.equal(await h.duplicator.acknowledgeVisible(input),false);assert.equal(h.map.size,1);
});

test('a new duplicate waits for noncancellable visible-reference cleanup before choosing its request',async()=>{
 let release,generated=0,calls=0;const map=new Map(),requests=[],key=`hof.copy.${USER}.${SOURCE}`;
 const d=createNativeOfferDuplicator({storage:{getItem:async k=>map.get(k)||null,setItem:async(k,v)=>{map.set(k,v);},removeItem:async k=>{await new Promise(r=>{release=r;});map.delete(k);}},createRequestId:()=>++generated===1?REQUEST:OTHER,copyOffer:async(u,o,r)=>{calls++;requests.push(r);return result();}});
 await d.duplicate({userId:USER,offerId:SOURCE});const acknowledged=d.acknowledgeVisible({userId:USER,offerId:SOURCE,copyId:COPY});
 await new Promise(r=>setImmediate(r));const next=d.duplicate({userId:USER,offerId:SOURCE});await new Promise(r=>setImmediate(r));assert.equal(calls,1);assert.equal(map.get(key),REQUEST);
 release();assert.equal(await acknowledged,true);await next;assert.deepEqual(requests,[REQUEST,OTHER]);assert.equal(map.get(key),OTHER);
});

test('account change while reading the visible-copy reference preserves it without deleting',async()=>{
 let current=true,deletes=0,guardRead=false;
 const h=harness(async()=>result(),new Map(),{getItem:async()=>{if(guardRead)current=false;return guardRead?REQUEST:null;},removeItem:async()=>{deletes++;}});
 await h.duplicator.duplicate({userId:USER,offerId:SOURCE});guardRead=true;
 assert.equal(await h.duplicator.acknowledgeVisible({userId:USER,offerId:SOURCE,copyId:COPY,isCurrent:()=>current}),false);assert.equal(deletes,0);assert.equal(h.map.size,1);
});

test('stale duplicate callbacks never allocate or dispatch a new recovery request',async()=>{
 let calls=0;const h=harness(async()=>{calls++;return result();});
 await assert.rejects(h.duplicator.duplicate({userId:USER,offerId:SOURCE,isCurrent:()=>false}),{code:'account_changed'});
 assert.equal(h.map.size,0);assert.equal(h.generated(),0);assert.equal(calls,0);
});
