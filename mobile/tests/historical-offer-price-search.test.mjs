import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { searchAgentOffers } from '../src/data/agent-workspace.mjs';

async function searchUrl(term) {
  let requestUrl;
  const client = createClient('https://example.supabase.co', 'test-anon-key', {
    global: { fetch: async url => {
      requestUrl = new URL(url);
      return new Response('[]', {status: 200, headers: {'Content-Type': 'application/json'}});
    } }
  });
  await searchAgentOffers(client, 'owner-a', term);
  return requestUrl;
}

test('historical money-only searches include the current numeric price alongside legacy text', async () => {
  for (const [term, price] of [
    ['300000', '300000'], [' $300,000.00 ', '300000'],
    ['$425,000.50', '425000.5'], ['425000.50', '425000.5'],
    ['＄３００，０００．００', '300000']
  ]) {
    const url = await searchUrl(term);
    assert.equal(url.pathname, '/rest/v1/hof_offers');
    assert.equal(url.searchParams.get('user_id'), 'eq.owner-a');
    assert.equal(url.searchParams.get('deleted_at'), 'is.null');
    assert.equal(url.searchParams.getAll('or').length, 1);
    const filter = url.searchParams.get('or');
    assert.ok(filter.endsWith(`,offer_price.eq.${price})`), term);
    assert.match(filter, /^\(and\(or\(buyer_name\.ilike\./);
    assert.match(filter, /offer_data->>offerPrice\.ilike\./);
    assert.doesNotMatch(filter, /offer_price\.ilike|buyer_email|signwell_document_id/);
    assert.equal(url.searchParams.get('offset'), '0');
    assert.equal(url.searchParams.get('limit'), '101');
  }
});

test('non-money, invalid and unsafe amounts retain the existing text/date search', async () => {
  for (const term of ['Jordan 300000', '123 Main', '2026-10-26', '-300000',
    '300,00', '1e6', '0', '$0.00', '9007199254740992', '300000)']) {
    const url = await searchUrl(term);
    assert.doesNotMatch(url.searchParams.get('or'), /offer_price\.eq\./, term);
    assert.equal(url.searchParams.get('user_id'), 'eq.owner-a');
    assert.equal(url.searchParams.get('deleted_at'), 'is.null');
  }
});
