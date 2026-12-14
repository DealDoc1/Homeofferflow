import assert from 'node:assert/strict';
import test from 'node:test';
import { loadAgentOfferDetail, projectOfferReview } from '../src/api/offer-details.mjs';
import { createOfferReviewRequestGate } from '../src/data/offer-review-request.mjs';
const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OFFER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const packet = () => ({ offerId: OFFER, offer: { id: OFFER, buyer_name: 'Sample Buyer', buyer_email: 'buyer@example.test', property_address: '12 Example Street', property_city: 'Sherman', property_state: 'TX', property_zip: '75090', offer_price: 325000, status: 'Buyer Signatures Complete', offer_data: { financing: 'conventional', closingDate: '2026-12-30', optionDays: 7, privateNote: 'must not appear' } }, events: [{ privateMetadata: 'must not appear' }] });
const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const session = (id = USER, access_token = 'test-token') => ({ data: { session: { access_token, user: { id } } } });
const client = () => ({ auth: { getSession: async () => session() } });

test('review recovers a valid legacy price when the current column is absent, zero or invalid, while preserving a valid current price',()=>{
 for(const current of [null,undefined,0,'0','invalid',-1]){
  const p=packet();p.offer.offer_price=current;p.offer.offer_data.offerPrice='$425,000.25';
  assert.equal(projectOfferReview(p,OFFER).sections[2].fields[0].value,'$425,000.25');
 }
 const p=packet();p.offer.offer_price=325000.75;p.offer.offer_data.offerPrice=425000;
 assert.equal(projectOfferReview(p,OFFER).sections[2].fields[0].value,'$325,000.75');
 for(const legacy of ['1e6','1.001',true,'private detail',Number.POSITIVE_INFINITY]){
  p.offer.offer_price=null;p.offer.offer_data.offerPrice=legacy;
  assert.equal(projectOfferReview(p,OFFER).sections[2].fields[0].value,'Price not set');
 }
});

test('review loads from the existing owner-scoped API with a GET and bearer session', async () => {
  const calls = [];
  const detail = await loadAgentOfferDetail(client(), USER, OFFER, { fetchImpl: async (url, request) => { calls.push({ url: new URL(url), request }); return response(packet()); } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.searchParams.get('scope'), 'agent_offer_detail');
  assert.equal(calls[0].url.searchParams.get('offer_id'), OFFER);
  assert.equal(calls[0].request.method, 'GET');
  assert.equal(calls[0].request.headers.Authorization, 'Bearer test-token');
  assert.equal(calls[0].request.body, undefined);
  assert.equal(detail.address, '12 Example Street');
  assert.equal(detail.completedPdfAvailable, true);
  assert.equal(detail.sections[2].fields[0].value, '$325,000');
  assert.equal(detail.sections[2].fields[3].value, '7 days');
  assert.doesNotMatch(JSON.stringify(detail), /must not appear|privateMetadata|privateNote/);
});

test('review rejects a mismatched offer instead of rendering another transaction', async () => {
  for (const value of [{ ...packet(), offerId: OTHER }, { ...packet(), offer: { ...packet().offer, id: OTHER } }]) {
    await assert.rejects(loadAgentOfferDetail(client(), USER, OFFER, { fetchImpl: async () => response(value) }), /couldn’t load/);
  }
});

test('untrusted shape and absent values cannot masquerade as saved transaction terms', () => {
  assert.throws(() => projectOfferReview({ offerId: OFFER, offer: [] }, OFFER));
  const result = projectOfferReview({ offerId: OFFER, offer: { id: OFFER, offer_data: [] } }, OFFER);
  assert.equal(result.completedPdfAvailable, false);
  assert.equal(result.address, 'Property address not added');
  assert.equal(result.sections[2].fields[0].value, 'Price not set');
  assert.equal(result.sections[0].fields[0].value, 'Not provided');
  const long = packet(); long.offer.buyer_name = '李😀'.repeat(400); long.offer.offer_data.optionDays = -3;
  const detail = projectOfferReview(long, OFFER);
  assert.ok(detail.sections[0].fields[0].value.length <= 200);
  assert.equal(detail.sections[2].fields[3].value, 'Not provided');
});

test('missing and failed offers show fixed recovery messages without server text', async () => {
  for (const status of [404, 403, 500, 503]) {
    await assert.rejects(loadAgentOfferDetail(client(), USER, OFFER, { fetchImpl: async () => response({ error: 'private backend detail' }, status) }), error => !error.message.includes('private backend') && /available|couldn’t load/.test(error.message));
  }
});

test('an account change before the request prevents network access', async () => {
  let called = false;
  await assert.rejects(loadAgentOfferDetail({ auth: { getSession: async () => session(OTHER) } }, USER, OFFER, { fetchImpl: async () => { called = true; } }), { code: 'account_changed' });
  assert.equal(called, false);
});

test('an account change while reading the body discards the returned details', async () => {
  let current = USER;
  await assert.rejects(loadAgentOfferDetail({ auth: { getSession: async () => session(current) } }, USER, OFFER, { fetchImpl: async () => ({ ok: true, status: 200, json: async () => { current = OTHER; return packet(); } }) }), { code: 'account_changed' });
});

test('expired session refresh retries only with the same account', async () => {
  const c = client(); c.auth.refreshSession = async () => session(USER, 'refreshed-token');
  const tokens = [];
  await loadAgentOfferDetail(c, USER, OFFER, { fetchImpl: async (_, request) => { tokens.push(request.headers.Authorization); return tokens.length === 1 ? response({}, 401) : response(packet()); } });
  assert.deepEqual(tokens, ['Bearer test-token', 'Bearer refreshed-token']);
  c.auth.refreshSession = async () => session(OTHER, 'other-token');
  let calls = 0;
  await assert.rejects(loadAgentOfferDetail(c, USER, OFFER, { fetchImpl: async () => { calls++; return response({}, 401); } }), { code: 'account_changed' });
  assert.equal(calls, 1);
});

test('the whole read is bounded even if session lookup or JSON decoding stalls', async () => {
  const never = () => new Promise(() => {});
  await assert.rejects(loadAgentOfferDetail({ auth: { getSession: never } }, USER, OFFER, { timeoutMs: 5 }), /too long/);
  await assert.rejects(loadAgentOfferDetail(client(), USER, OFFER, { timeoutMs: 5, fetchImpl: async () => ({ ok: true, status: 200, json: never }) }), /too long/);
});

test('invalid IDs and insecure service origins never make requests', async () => {
  const fetchImpl = async () => assert.fail('invalid input must not request');
  await assert.rejects(loadAgentOfferDetail(client(), USER, '../private', { fetchImpl }));
  await assert.rejects(loadAgentOfferDetail(client(), USER, OFFER, { fetchImpl, apiUrl: 'http://example.test/api' }));
  await assert.rejects(loadAgentOfferDetail(client(), USER, OFFER, { fetchImpl, apiUrl: 'https://secret@example.test/api' }));
});

test('closing, changing offers and reopening prevent stale review responses from winning', () => {
  const gate = createOfferReviewRequestGate(); const first = gate.begin(); const second = gate.begin();
  assert.equal(gate.isCurrent(first), false); assert.equal(gate.isCurrent(second), true);
  gate.close(); assert.equal(gate.isCurrent(second), false);
  const reopened = gate.begin(); assert.equal(gate.isCurrent(first), false); assert.equal(gate.isCurrent(reopened), true);
});

test('unsigned and status actions require prepared evidence and a saved provider identity respectively',()=>{const row=packet();for(const status of ['Draft','Generating','Generation Failed']){const value=projectOfferReview({...row,offer:{...row.offer,status,generated_at:'saved',signwell_document_id:'existing'}},OFFER);assert.equal(value.unsignedPdfAvailable,false);}const prepared=projectOfferReview({...row,offer:{...row.offer,status:'Generated'}},OFFER);assert.equal(prepared.unsignedPdfAvailable,true);assert.equal(prepared.signingStatusAvailable,false);const signing=projectOfferReview({...row,offer:{...row.offer,status:'Awaiting Buyer Signature',signwell_document_id:'existing'}},OFFER);assert.equal(signing.unsignedPdfAvailable,true);assert.equal(signing.signingStatusAvailable,true);assert.equal(projectOfferReview({offerId:OFFER,offer:{id:OFFER,status:'Unknown',offer_data:{}}},OFFER).unsignedPdfAvailable,false);});
