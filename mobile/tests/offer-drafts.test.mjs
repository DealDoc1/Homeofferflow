import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createDraftRequestId, formatDraftPriceForEntry, MAX_BUYER_NAME_LENGTH, normalizeNativeDraft, saveOfferDraft, saveOfferDraftWithSessionRefresh, unformatDraftPriceForEntry } from '../src/api/offer-drafts.mjs';

const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const token = 'synthetic-access-token';
const offer = { property_address: '123 QA Road', buyer_name: 'QA Buyer', offer_price: '$425,000.50' };

function response(payload, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function sameAccountAuth(accessToken = 'refreshed-token') {
  return {
    getSession: async () => ({ data: { session: { user: { id: 'agent-1' } } } }),
    refreshSession: async () => ({ data: { session: { access_token: accessToken, user: { id: 'agent-1' } } } })
  };
}

test('native draft normalization requires buyer and accepts an optional price', () => {
  assert.deepEqual(normalizeNativeDraft(offer), {
    buyer_name: 'QA Buyer', offer_price: 425000.5
  });
  assert.equal(normalizeNativeDraft({ buyer_name: 'QA Buyer' }).offer_price, null);
  assert.throws(() => normalizeNativeDraft({ property_address: '123 QA Road' }), /buyer name/);
  assert.throws(() => normalizeNativeDraft({ ...offer, offer_price: '-2' }), /offer price/);
  assert.throws(() => normalizeNativeDraft({ ...offer, offer_price: '0' }), /greater than \$0/);
  assert.throws(() => normalizeNativeDraft({ ...offer, offer_price: '9'.repeat(400) }), /offer price/);
  assert.throws(() => normalizeNativeDraft({ ...offer, offer_price: '9007199254740993' }), /offer price/);
  assert.throws(() => normalizeNativeDraft({ ...offer, offer_price: '90071992547409.91' }), /offer price/);
});

test('quick-draft save binds session recovery to the account that opened the form', () => {
  assert.match(app, /saveOfferDraftWithSessionRefresh\(\{\s*accessToken: session\.access_token,\s*auth: supabase\.auth,\s*expectedUserId: session\.user\?\.id,/);
});

test('native draft prices require correctly grouped commas and preserve cents', () => {
  for (const price of ['$1,2', '1,,000', '12,34,567', '$', '$ 1,2', '425 000']) {
    assert.throws(() => normalizeNativeDraft({ ...offer, offer_price: price }), /offer price/, price);
  }
  assert.deepEqual(normalizeNativeDraft({ ...offer, offer_price: '$1,234,567.80' }), {
    buyer_name: 'QA Buyer', offer_price: 1234567.8
  });
  assert.match(app, /else if \(cause\?\.code === 'invalid_draft'\) \{\s*setError\(cause\.message\);/);
});

test('native quick drafts preserve an optional co-buyer and enforce the shared name limit', () => {
  assert.deepEqual(normalizeNativeDraft({ ...offer, buyer2_name: '  Second Buyer  ' }), {
    buyer_name: 'QA Buyer', buyer2_name: 'Second Buyer', offer_price: 425000.5
  });
  assert.deepEqual(normalizeNativeDraft({ ...offer, buyer2_name: '' }), {
    buyer_name: 'QA Buyer', buyer2_name: '', offer_price: 425000.5
  });
  assert.throws(() => normalizeNativeDraft({ ...offer, buyer2_name: 'B'.repeat(181) }), /co-buyer name to 180 characters or fewer/);
  assert.match(app, /accessibilityLabel="Co-buyer name, optional"/);
  assert.match(app, /offer: \{ buyer_name: buyerName, buyer2_name: coBuyerName, offer_price: offerPrice \}/);
});

test('native buyer name matches the existing 180-character transaction limit in the editor and save helper', () => {
  assert.equal(MAX_BUYER_NAME_LENGTH, 180);
  assert.equal(normalizeNativeDraft({ buyer_name: 'A'.repeat(180) }).buyer_name.length, 180);
  assert.throws(() => normalizeNativeDraft({ buyer_name: 'A'.repeat(181) }), /180 characters or fewer/);
  assert.match(app, /accessibilityLabel="Buyer name"[^\n]*maxLength=\{MAX_BUYER_NAME_LENGTH\}/);
});

test('existing draft prices use readable grouping without changing cents or large integer precision', () => {
  assert.equal(formatDraftPriceForEntry(425000), '425,000');
  assert.equal(formatDraftPriceForEntry('425000.50'), '425,000.50');
  assert.equal(formatDraftPriceForEntry('$425,000.50'), '425,000.50');
  assert.equal(formatDraftPriceForEntry('9007199254740993'), '9,007,199,254,740,993');
  assert.equal(formatDraftPriceForEntry(null), '');
  assert.equal(formatDraftPriceForEntry('invalid'), 'invalid');
});

test('price formatting and focus preserve malformed grouping for correction instead of changing its value', () => {
  assert.equal(formatDraftPriceForEntry('$425,000.50'), '425,000.50');
  assert.equal(unformatDraftPriceForEntry('$425,000.50'), '425000.50');
  assert.equal(formatDraftPriceForEntry('$1,2'), '$1,2');
  assert.equal(unformatDraftPriceForEntry('$1,2'), '$1,2');
  assert.match(app, /onFocus=\{\(\) => setOfferPrice\(\(value\) => unformatDraftPriceForEntry\(value\)\)\}/);
  assert.match(app, /onBlur=\{\(\) => setOfferPrice\(\(value\) => formatDraftPriceForEntry\(value\)\)\}/);
});

test('create sends only draft fields through the owner-authenticated API', async () => {
  let request;
  const saved = await saveOfferDraft({ accessToken: token, offer, fetchImpl: async (...args) => {
    request = args;
    return response({ draft: { id: 'saved-id', status: 'Draft' } }, 201);
  } });
  assert.equal(saved.id, 'saved-id');
  assert.equal(request[0], 'https://www.homeofferflow.com/api/offer-draft');
  assert.equal(request[1].headers.Authorization, `Bearer ${token}`);
  assert.deepEqual(JSON.parse(request[1].body), {
    offerId: null,
    draft: { buyer_name: 'QA Buyer', offer_price: 425000.5 }
  });
});

test('create keeps a stable request key for retry-safe draft creation', async () => {
  const requestId = '44444444-4444-4444-8444-444444444444';
  let body;
  await saveOfferDraft({ accessToken: token, offer, clientRequestId: requestId, fetchImpl: async (_url, options) => {
    body = JSON.parse(options.body);
    return response({ draft: { id: 'saved-id' } }, 201);
  } });
  assert.equal(body.clientRequestId, requestId);
  assert.match(createDraftRequestId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});

test('update keeps its offer ID and sends the latest normalized values', async () => {
  let body;
  await saveOfferDraft({ accessToken: token, offerId: 'existing-id', offer: { ...offer, buyer_name: 'Updated Buyer', buyer2_name: 'Updated Co-buyer' }, fetchImpl: async (_url, options) => {
    body = JSON.parse(options.body);
    return response({ draft: { id: 'existing-id' } });
  } });
  assert.equal(body.offerId, 'existing-id');
  assert.equal(body.clientRequestId, undefined);
  assert.equal(body.expectedLastUpdated, undefined);
  assert.equal(body.draft.property_address, undefined);
  assert.equal(body.draft.buyer_name, 'Updated Buyer');
  assert.equal(body.draft.buyer2_name, 'Updated Co-buyer');
});

test('native edits send an explicit blank to clear a co-buyer from the saved draft', async () => {
  let body;
  await saveOfferDraft({ accessToken: token, offerId: 'existing-id', offer: { ...offer, buyer2_name: '' }, fetchImpl: async (_url, options) => {
    body = JSON.parse(options.body);
    return response({ draft: { id: 'existing-id' } });
  } });
  assert.equal(body.draft.buyer2_name, '');
});

test('native update includes the version captured when the draft was opened', async () => {
  let body;
  await saveOfferDraft({
    accessToken: token,
    offerId: 'existing-id',
    expectedLastUpdated: '2026-10-23T10:00:00.000Z',
    offer,
    fetchImpl: async (_url, options) => {
      body = JSON.parse(options.body);
      return response({ draft: { id: 'existing-id' } });
    }
  });
  assert.equal(body.expectedLastUpdated, '2026-10-23T10:00:00.000Z');
});

test('prepared-packet and concurrent-update conflicts keep their server codes', async () => {
  for (const [code, status] of [['offer_prepared', 409], ['offer_draft_conflict', 409]]) {
    await assert.rejects(
      saveOfferDraft({ accessToken: token, offer: { ...offer, id: 'existing-id' }, fetchImpl: async () => response({ code, error: 'Server protection' }, status) }),
      (error) => error.code === code && error.status === status
    );
  }
});

test('missing authentication, network failure, and uncertain saves are surfaced safely', async () => {
  await assert.rejects(saveOfferDraft({ accessToken: '', offer }), (error) => error.code === 'unauthorized');
  await assert.rejects(saveOfferDraft({ accessToken: token, offer, fetchImpl: async () => { throw new Error('offline'); } }), /offline/);
  await assert.rejects(saveOfferDraft({ accessToken: token, offer, fetchImpl: async () => response({}) }), /confirm that this draft was saved/);
});

test('a null error body preserves HTTP status and a null success body never confirms a save', async () => {
  for (const status of [401, 409, 503]) {
    await assert.rejects(saveOfferDraft({ accessToken: token, offer,
      fetchImpl: async () => response(null, status) }), error => {
      assert.equal(error.status, status);
      assert.equal(error instanceof TypeError, false);
      return true;
    });
  }
  for (const payload of [null, [], 'unexpected', 42]) {
    await assert.rejects(saveOfferDraft({ accessToken: token, offer,
      fetchImpl: async () => response(payload) }), /confirm that this draft was saved/);
  }
});

test('a null unauthorized body still refreshes once and retains the original create request key', async () => {
  const bodies = [];
  let refreshes = 0;
  const result = await saveOfferDraftWithSessionRefresh({
    accessToken: 'expired-token', expectedUserId: 'agent-1', offer,
    clientRequestId: '55555555-5555-4555-8555-555555555555',
    auth: { ...sameAccountAuth(), refreshSession: async () => {
      refreshes++;
      return { data: { session: { access_token: 'refreshed-token', user: { id: 'agent-1' } } } };
    } },
    fetchImpl: async (_url, options) => {
      bodies.push(JSON.parse(options.body));
      return bodies.length === 1 ? response(null, 401) : response({ draft: { id: 'saved-id' } }, 201);
    }
  });
  assert.equal(result.id, 'saved-id');
  assert.equal(refreshes, 1);
  assert.equal(bodies.length, 2);
  assert.deepEqual(bodies[0], bodies[1]);
  assert.equal(bodies[1].clientRequestId, '55555555-5555-4555-8555-555555555555');
});

test('an uncertain null save result is never automatically replayed', async () => {
  for (const status of [200, 503]) {
    let requests = 0;
    let refreshes = 0;
    await assert.rejects(saveOfferDraftWithSessionRefresh({
      accessToken: token, offer, expectedUserId: 'agent-1',
      auth: { ...sameAccountAuth(), refreshSession: async () => { refreshes++; throw new Error('unexpected refresh'); } },
      fetchImpl: async () => { requests++; return response(null, status); }
    }));
    assert.equal(requests, 1);
    assert.equal(refreshes, 0);
  }
});

test('a null unauthorized response cannot retry under a different account', async () => {
  let requests = 0;
  let refreshes = 0;
  await assert.rejects(saveOfferDraftWithSessionRefresh({
    accessToken: token, offer, expectedUserId: 'agent-1',
    auth: { getSession: async () => ({ data: { session: { user: { id: 'agent-2' } } } }),
      refreshSession: async () => { refreshes++; throw new Error('unexpected refresh'); } },
    fetchImpl: async () => { requests++; return response(null, 401); }
  }), error => error.code === 'account_changed' && /changes are still in this form/.test(error.message));
  assert.equal(requests, 1);
  assert.equal(refreshes, 0);
});

test('a stalled draft request or response body aborts at the deadline and reports an uncertain result', async () => {
  for (const phase of ['request', 'response body']) {
    let signal;
    const fetchImpl = async (_url, options) => {
      signal = options.signal;
      if (phase === 'request') {
        return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
      }
      return {
        ok: true,
        async json() {
          return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
        }
      };
    };
    await assert.rejects(saveOfferDraft({ accessToken: token, offer, fetchImpl, timeoutMs: 5 }), (error) => {
      assert.equal(error.code, 'draft_save_unconfirmed');
      assert.match(error.message, /request timed out/);
      return true;
    });
    assert.equal(signal.aborted, true);
  }
});

test('a rejected draft save refreshes the session once and retries the same guarded request', async () => {
  let requests = 0;
  let refreshes = 0;
  let firstBody;
  let retryBody;
  const saved = await saveOfferDraftWithSessionRefresh({
    accessToken: 'expired-token',
    auth: { ...sameAccountAuth(), refreshSession: async () => { refreshes++; return { data: { session: { access_token: 'refreshed-token', user: { id: 'agent-1' } } } }; } },
    expectedUserId: 'agent-1',
    offerId: 'existing-id',
    expectedLastUpdated: 'version-1',
    clientRequestId: 'stable-request-id',
    offer,
    fetchImpl: async (_url, options) => {
      requests++;
      if (requests === 1) {
        firstBody = JSON.parse(options.body);
        assert.equal(options.headers.Authorization, 'Bearer expired-token');
        return response({ error: 'Please sign in again to save this draft.' }, 401);
      }
      retryBody = JSON.parse(options.body);
      assert.equal(options.headers.Authorization, 'Bearer refreshed-token');
      return response({ draft: { id: 'existing-id' } });
    }
  });
  assert.equal(saved.id, 'existing-id');
  assert.equal(requests, 2);
  assert.equal(refreshes, 1);
  assert.deepEqual(retryBody, firstBody);
  assert.equal(retryBody.expectedLastUpdated, 'version-1');
  assert.equal(retryBody.clientRequestId, undefined);
});

test('an auth refresh failure preserves the draft and does not resend the rejected request', async () => {
  let requests = 0;
  await assert.rejects(saveOfferDraftWithSessionRefresh({
    accessToken: 'expired-token', offer, auth: { ...sameAccountAuth(), refreshSession: async () => ({ error: new Error('expired') }) }, expectedUserId: 'agent-1',
    fetchImpl: async () => { requests++; return response({ error: 'Unauthorized' }, 401); }
  }), (error) => error.code === 'unauthorized' && error.status === 401 && /changes are still in this form/.test(error.message));
  assert.equal(requests, 1);
});

test('a draft-create auth retry reuses its original idempotency key', async () => {
  const requestId = '55555555-5555-4555-8555-555555555555';
  const bodies = [];
  let requests = 0;
  await saveOfferDraftWithSessionRefresh({
    accessToken: 'expired-token', offer, clientRequestId: requestId,
    auth: sameAccountAuth(), expectedUserId: 'agent-1',
    fetchImpl: async (_url, options) => {
      bodies.push(JSON.parse(options.body));
      requests++;
      return requests === 1 ? response({ error: 'Unauthorized' }, 401) : response({ draft: { id: 'saved-id' } }, 201);
    }
  });
  assert.equal(bodies[0].clientRequestId, requestId);
  assert.deepEqual(bodies[1], bodies[0]);
});

test('non-authentication errors never trigger a session refresh retry', async () => {
  let refreshes = 0;
  let requests = 0;
  await assert.rejects(saveOfferDraftWithSessionRefresh({
    accessToken: token, offer, auth: { ...sameAccountAuth(), refreshSession: async () => { refreshes++; return { data: { session: { access_token: 'new-token', user: { id: 'agent-1' } } } }; } }, expectedUserId: 'agent-1',
    fetchImpl: async () => { requests++; throw new Error('offline'); }
  }), /offline/);
  assert.equal(refreshes, 0);
  assert.equal(requests, 1);
});

test('a draft auth retry stops before refresh when the active account changed', async () => {
  let requests = 0;
  let refreshes = 0;
  await assert.rejects(saveOfferDraftWithSessionRefresh({
    accessToken: 'expired-token', offer, expectedUserId: 'agent-1',
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'agent-2' } } } }),
      refreshSession: async () => { refreshes++; return { data: { session: { access_token: 'wrong-token', user: { id: 'agent-2' } } } }; }
    },
    fetchImpl: async () => { requests++; return response({ error: 'Unauthorized' }, 401); }
  }), error => error.code === 'account_changed' && /Your changes are still in this form/.test(error.message));
  assert.equal(requests, 1);
  assert.equal(refreshes, 0);
});

test('a refreshed draft session from another account is never retried', async () => {
  let requests = 0;
  await assert.rejects(saveOfferDraftWithSessionRefresh({
    accessToken: 'expired-token', offer, expectedUserId: 'agent-1',
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'agent-1' } } } }),
      refreshSession: async () => ({ data: { session: { access_token: 'wrong-token', user: { id: 'agent-2' } } } })
    },
    fetchImpl: async () => { requests++; return response({ error: 'Unauthorized' }, 401); }
  }), error => error.code === 'account_changed');
  assert.equal(requests, 1);
});

test('overflowing or rounded prices are rejected before serialization or network access', async () => {
  let called = false;
  for (const price of ['9'.repeat(400), '9007199254740993', '90071992547409.91']) {
    await assert.rejects(
      saveOfferDraft({
        accessToken: token,
        offer: { buyer_name: 'QA Buyer', offer_price: price },
        fetchImpl: async () => { called = true; return response({ draft: { id: 'unexpected' } }); }
      }),
      (error) => error.code === 'invalid_draft' && /offer price/.test(error.message)
    );
  }
  assert.equal(called, false);
});

test('malformed comma grouping is rejected before serialization or network access', async () => {
  let called = false;
  for (const price of ['$1,2', '1,,000', '12,34,567']) {
    await assert.rejects(
      saveOfferDraft({
        accessToken: token,
        offer: { buyer_name: 'QA Buyer', offer_price: price },
        fetchImpl: async () => { called = true; return response({ draft: { id: 'unexpected' } }); }
      }),
      (error) => error.code === 'invalid_draft' && /offer price/.test(error.message)
    );
  }
  assert.equal(called, false);
});
