import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { downloadCompletedOfferPdf, refreshOfferSignatureStatus } from '../src/api/signing-status.mjs';

const appSource = fs.readFileSync(path.join(import.meta.dirname, '..', 'App.jsx'), 'utf8');

function response(status, payload) {
  return { status, ok: status >= 200 && status < 300, json: async () => payload };
}

test('refreshes one offer through the existing API with the active bearer token', async () => {
  let request;
  const status = await refreshOfferSignatureStatus({
    accessToken: 'user-access-token',
    offerId: 'offer-123',
    apiBaseUrl: 'https://www.homeofferflow.com',
    fetchImpl: async (...args) => {
      request = args;
      return response(200, { ok: true, offerId: 'offer-123', status: 'Partially Signed', emailDeliveryBounced: true });
    }
  });

  assert.deepEqual(status, { status: 'Partially Signed', emailDeliveryBounced: true, signerProgress: null });
  assert.equal(request[0], 'https://www.homeofferflow.com/api/signwell-status');
  assert.equal(request[1].method, 'POST');
  assert.equal(request[1].headers.Authorization, 'Bearer user-access-token');
  assert.ok(request[1].signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(request[1].body), { offerId: 'offer-123', responseShape: 'status_only' });
});

test('passes the active Supabase session and account identity to status and PDF recovery', () => {
  assert.match(appSource, /refreshOfferSignatureStatus\(\{[\s\S]*?auth: supabase\.auth,[\s\S]*?expectedUserId: userId/);
  assert.match(appSource, /openCompletedOfferPdfPreview\(\{[\s\S]*?auth: supabase\.auth,[\s\S]*?expectedUserId: userId/);
});

test('keeps the successful signing check and local time visible if the status hides refresh', () => {
  assert.match(appSource, /describeSigningRefreshResult\(latestStatus\)/);
  assert.match(appSource, /\(canRefresh \|\| !!refreshMessage\) && \([\s\S]*?\{canRefresh && <Pressable[\s\S]*?<Text accessibilityLiveRegion="polite" style=\{styles\.refreshMessage\}>\{refreshMessage\}<\/Text>/);
});

test('keeps only a valid aggregate signer count from the status-only API', async () => {
  const status = await refreshOfferSignatureStatus({
    accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'https://homeofferflow.com',
    fetchImpl: async () => response(200, {
      ok: true, status: 'Partially Signed', signerProgress: { completed: 1, total: 2, names: ['private'], email: 'private@example.test' }
    })
  });
  assert.deepEqual(status, { status: 'Partially Signed', emailDeliveryBounced: false, signerProgress: { completed: 1, total: 2 } });

  for (const signerProgress of [
    { completed: -1, total: 2 }, { completed: 3, total: 2 }, { completed: 0, total: 0 },
    { completed: '1', total: 2 }, null
  ]) {
    const result = await refreshOfferSignatureStatus({
      accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'https://homeofferflow.com',
      fetchImpl: async () => response(200, { ok: true, status: 'Awaiting Buyer Signature', signerProgress })
    });
    assert.equal(result.signerProgress, null);
  }
});

test('does not expose provider or database errors from the API', async () => {
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'https://homeofferflow.com',
    fetchImpl: async () => response(400, { error: 'raw SignWell token or database diagnostic' })
  }), (error) => {
    assert.equal(error.message, 'We couldn’t refresh the signing status. Please try again.');
    assert.doesNotMatch(error.message, /SignWell token|database diagnostic/);
    return true;
  });
});

test('shows safe sign-in and conflict recovery messages', async () => {
  for (const [statusCode, expected] of [
    [401, 'Your session expired. Sign out and sign in again, then retry.'],
    [409, 'This status changed during refresh. Try again.']
  ]) {
    await assert.rejects(refreshOfferSignatureStatus({
      accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'https://homeofferflow.com',
      fetchImpl: async () => response(statusCode, { error: 'private server detail' })
    }), new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('refreshes the current agent session once after a rejected signing-status token', async () => {
  const authorization = [];
  const authCalls = [];
  let requests = 0;
  const status = await refreshOfferSignatureStatus({
    accessToken: 'expired-token', expectedUserId: 'agent-1', offerId: 'offer-123',
    auth: {
      async getSession() { authCalls.push('getSession'); return { data: { session: { user: { id: 'agent-1' } } }, error: null }; },
      async refreshSession() { authCalls.push('refreshSession'); return { data: { session: { access_token: 'refreshed-token', user: { id: 'agent-1' } } }, error: null }; }
    },
    fetchImpl: async (_url, options) => {
      requests += 1;
      authorization.push(options.headers.Authorization);
      return requests === 1
        ? response(401, { error: 'expired' })
        : response(200, { ok: true, status: 'Viewed' });
    }
  });
  assert.deepEqual(status, { status: 'Viewed', emailDeliveryBounced: false, signerProgress: null });
  assert.deepEqual(authCalls, ['getSession', 'refreshSession']);
  assert.deepEqual(authorization, ['Bearer expired-token', 'Bearer refreshed-token']);
  assert.equal(requests, 2);
});

test('does not retry signing-status access after an account switch during refresh', async () => {
  let requests = 0;
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'expired-token', expectedUserId: 'agent-1', offerId: 'offer-123',
    auth: {
      async getSession() { return { data: { session: { user: { id: 'agent-1' } } }, error: null }; },
      async refreshSession() { return { data: { session: { access_token: 'other-account-token', user: { id: 'agent-2' } } }, error: null }; }
    },
    fetchImpl: async () => { requests += 1; return response(401, {}); }
  }), /account changed before signing status could be confirmed/);
  assert.equal(requests, 1);
});

test('does not refresh or retry when the current account session is unavailable', async () => {
  let refreshes = 0;
  let requests = 0;
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'expired-token', expectedUserId: 'agent-1', offerId: 'offer-123',
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      async refreshSession() { refreshes += 1; return { data: { session: null }, error: null }; }
    },
    fetchImpl: async () => { requests += 1; return response(401, {}); }
  }), /Your session expired/);
  assert.equal(requests, 1);
  assert.equal(refreshes, 0);
});

test('keeps refresh-token errors private and does not retry the request', async () => {
  let requests = 0;
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'expired-token', expectedUserId: 'agent-1', offerId: 'offer-123',
    auth: {
      async getSession() { return { data: { session: { user: { id: 'agent-1' } } }, error: null }; },
      async refreshSession() { throw new Error('private refresh token diagnostic'); }
    },
    fetchImpl: async () => { requests += 1; return response(401, {}); }
  }), (error) => {
    assert.match(error.message, /Your session expired/);
    assert.doesNotMatch(error.message, /private refresh token diagnostic/);
    return true;
  });
  assert.equal(requests, 1);
});

test('does not refresh or retry again when the refreshed signing-status token is rejected', async () => {
  let refreshes = 0;
  let requests = 0;
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'expired-token', expectedUserId: 'agent-1', offerId: 'offer-123',
    auth: {
      async getSession() { return { data: { session: { user: { id: 'agent-1' } } }, error: null }; },
      async refreshSession() { refreshes += 1; return { data: { session: { access_token: 'new-token', user: { id: 'agent-1' } } }, error: null }; }
    },
    fetchImpl: async () => { requests += 1; return response(401, {}); }
  }), /Your session expired/);
  assert.equal(requests, 2);
  assert.equal(refreshes, 1);
});

test('recovers a completed-PDF download once with the refreshed same-account token', async () => {
  const authorization = [];
  let requests = 0;
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x51, 0x41]);
  const bytes = await downloadCompletedOfferPdf({
    accessToken: 'expired-token', expectedUserId: 'agent-1', offerId: 'offer-123',
    auth: {
      async getSession() { return { data: { session: { user: { id: 'agent-1' } } }, error: null }; },
      async refreshSession() { return { data: { session: { access_token: 'refreshed-token', user: { id: 'agent-1' } } }, error: null }; }
    },
    fetchImpl: async (_url, options) => {
      requests += 1;
      authorization.push(options.headers.Authorization);
      return requests === 1
        ? response(401, {})
        : { status: 200, ok: true, headers: { get: () => 'application/pdf' }, arrayBuffer: async () => pdf.buffer };
    }
  });
  assert.deepEqual(Array.from(bytes), Array.from(pdf));
  assert.deepEqual(authorization, ['Bearer expired-token', 'Bearer refreshed-token']);
});

test('rejects insecure service URLs, incomplete requests, and unrecognized statuses', async () => {
  await assert.rejects(refreshOfferSignatureStatus({ accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'http://example.com', fetchImpl: async () => response(200, {}) }), /secure connection/);
  await assert.rejects(refreshOfferSignatureStatus({ accessToken: '', offerId: 'offer-123', fetchImpl: async () => response(200, {}) }), /Sign in again/);
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'https://homeofferflow.com',
    fetchImpl: async () => response(200, { ok: true, status: 'completed by unexpected provider alias' })
  }), /Refresh this card before relying on the displayed status/);
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'https://homeofferflow.com',
    fetchImpl: async () => response(200, null)
  }), /Please try again/);
});

test('turns network failures into a retryable customer message', async () => {
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'https://homeofferflow.com',
    fetchImpl: async () => { throw new Error('socket detail'); }
  }), /Check your connection and try again/);
});

test('aborts a stalled signing-status request and asks the agent to refresh before relying on stale status', async () => {
  let signal;
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'https://homeofferflow.com', timeoutMs: 5,
    fetchImpl: async (_url, options) => { signal = options.signal; return new Promise(() => {}); }
  }), (error) => {
    assert.equal(error.code, 'signing_status_timeout');
    assert.equal(error.message, 'We couldn’t confirm the latest signing status. Refresh this card before relying on the displayed status.');
    return true;
  });
  assert.equal(signal.aborted, true);
});

test('downloads the completed offer PDF through the owner-scoped API without requesting provider IDs', async () => {
  let request;
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x51, 0x41]);
  const bytes = await downloadCompletedOfferPdf({
    accessToken: 'user-access-token', offerId: 'offer-123', apiBaseUrl: 'https://www.homeofferflow.com',
    fetchImpl: async (...args) => {
      request = args;
      return { status: 200, ok: true, headers: { get: () => 'application/pdf' }, arrayBuffer: async () => pdf.buffer };
    }
  });

  assert.deepEqual(Array.from(bytes), Array.from(pdf));
  assert.equal(request[0], 'https://www.homeofferflow.com/api/signwell-status');
  assert.equal(request[1].method, 'POST');
  assert.equal(request[1].headers.Authorization, 'Bearer user-access-token');
  assert.deepEqual(JSON.parse(request[1].body), { offerId: 'offer-123', action: 'download_completed_pdf' });
  assert.equal(Object.hasOwn(JSON.parse(request[1].body), 'signwellDocumentId'), false);
  assert.ok(request[1].signal instanceof AbortSignal);
});

test('rejects non-PDF, malformed PDF, unavailable completion and expired sessions safely', async () => {
  await assert.rejects(downloadCompletedOfferPdf({
    accessToken: 'token', offerId: 'offer-123', fetchImpl: async () => response(401, { error: 'private detail' })
  }), /session expired/);
  await assert.rejects(downloadCompletedOfferPdf({
    accessToken: 'token', offerId: 'offer-123', fetchImpl: async () => response(400, { error: 'raw provider detail' })
  }), /not available yet.*Refresh signing status/);
  await assert.rejects(downloadCompletedOfferPdf({
    accessToken: 'token', offerId: 'offer-123', fetchImpl: async () => response(504, { error: 'provider timeout detail' })
  }), /taking too long to retrieve.*Wait a moment/);
  await assert.rejects(downloadCompletedOfferPdf({
    accessToken: 'token', offerId: 'offer-123', fetchImpl: async () => ({ status: 200, ok: true, headers: { get: () => 'application/json' }, arrayBuffer: async () => new ArrayBuffer(8) })
  }), /did not return a PDF/);
  await assert.rejects(downloadCompletedOfferPdf({
    accessToken: 'token', offerId: 'offer-123', fetchImpl: async () => ({ status: 200, ok: true, headers: { get: () => 'application/pdf' }, arrayBuffer: async () => new Uint8Array([0, 1, 2, 3, 4]).buffer })
  }), /invalid PDF/);
});

test('bounds stalled completed-PDF responses and reports a retryable timeout', async () => {
  let signal;
  await assert.rejects(downloadCompletedOfferPdf({
    accessToken: 'token', offerId: 'offer-123', timeoutMs: 5,
    fetchImpl: async (_url, options) => {
      signal = options.signal;
      return { status: 200, ok: true, headers: { get: () => 'application/pdf' }, arrayBuffer: () => new Promise(() => {}) };
    }
  }), (error) => {
    assert.equal(error.code, 'signing_status_timeout');
    assert.match(error.message, /taking too long to open/);
    return true;
  });
  assert.equal(signal.aborted, true);
});

test('bounds a stalled signing-status response body', async () => {
  let signal;
  await assert.rejects(refreshOfferSignatureStatus({
    accessToken: 'token', offerId: 'offer-123', apiBaseUrl: 'https://homeofferflow.com', timeoutMs: 5,
    fetchImpl: async (_url, options) => {
      signal = options.signal;
      return { status: 200, ok: true, json: () => new Promise(() => {}) };
    }
  }), /Refresh this card before relying on the displayed status/);
  assert.equal(signal.aborted, true);
});
