import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import {
  displayOfferAddress,
  displayOfferDate,
  displayOfferPrice,
  displayOfferStatus,
  hasActiveDeliveryBounce,
  primaryOfferActionLabel,
  displaySubscriptionAccess,
  displaySubscriptionPlan,
  shouldDisplaySubscriptionPlan,
  offerStatusTone,
  loadAgentWorkspace,
  loadMoreAgentOffers,
  searchAgentOffers,
  parseOfferDateSearch,
  OFFER_HISTORY_SEARCH_LIMIT,
  appendOfferPageForAccount,
  loadOfferActivity,
  loadOfferActivityPage,
  mergeOfferActivityEvents,
  retainWorkspaceSnapshotsOnPartialFailure
} from '../src/data/agent-workspace.mjs';

function queryClient(records = {}) {
  const calls = [];
  const client = {
    calls,
    historyRequests: [],
    async historyFetch(url, options) {
      client.historyRequests.push({url, options});
      if (options?.method === 'POST') {
        assert.deepEqual(JSON.parse(options.body), {action: 'load_agent_subscription'});
        const {data = null, error} = await records.hof_subscriptions || {};
        return {ok: !error, status: error ? 503 : 200,
          json: async () => error ? {error: 'Unavailable'} : {ok: true, subscription: data}};
      }
      const offset = Number(new URL(url).searchParams.get('offset'));
      const {data = [], error} = await records.hof_offers || {};
      const offers = (data || []).slice(0, 25);
      return {ok: !error, json: async () => error
        ? {error: error.message}
        : {offers, offset, nextOffset: offset + offers.length, hasMore: (data || []).length > 25}};
    },
    auth: { getSession: async () => ({ data: { session: { access_token: 'test-agent-token', user: { id: records.hof_profiles?.data?.id || 'owner-a' } } }, error: null }) },
    from(table) {
      const call = { table, filters: [], columns: '' };
      calls.push(call);
      const query = {
        select(columns) { call.columns = columns; return query; },
        eq(column, value) { call.filters.push(['eq', column, value]); return query; },
        is(column, value) { call.filters.push(['is', column, value]); return query; },
        or(value) { call.or = value; return query; },
        order(column, value) { (call.orders ||= []).push([column, value]); return query; },
        limit(value) { call.limit = value; return query; },
        range(from, to) { call.range = [from, to]; return query; },
        abortSignal(signal) { call.signal = signal; return query; },
        maybeSingle() { return Promise.resolve(records[table] || { data: null, error: null }); },
        then(resolve, reject) { return Promise.resolve(records[table] || { data: [], error: null }).then(resolve, reject); }
      };
      return query;
    }
  };
  return client;
}

function activityApi(records, overrides = {}) {
  const requests = [];
  return {
    requests,
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      if (overrides.fetchImpl) return overrides.fetchImpl(url, options);
      const params = new URL(url).searchParams;
      return { ok: true, json: async () => ({
        offerId: params.get('offer_id'), events: records,
        nextOffset: Number(params.get('offset')) + records.length, hasMore: overrides.hasMore === true
      }) };
    }
  };
}

test('loads the signed-in profile, private IABS and plan status, and safe offer summaries', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'owner-a', email: 'agent@example.com', role: 'agent' }, error: null },
    hof_agent_profiles: { data: { agent_name: 'Alex Agent', brokerage_name: 'Example Realty' }, error: null },
    hof_agent_documents: { data: { original_filename: 'Brokerage_IABS.pdf', byte_size: 4096, updated_at: '2026-10-22T10:00:00Z', storage_path: 'must-not-be-selected' }, error: null },
    hof_subscriptions: { data: { plan: 'agent_pro', status: 'trialing', packet_limit: 50, stripe_customer_id: 'must-not-be-selected' }, error: null },
    hof_offers: { data: [
      { id: 'offer-1', property_address: '123 Main St', buyer_name: 'Buyer One', buyer2_name: 'Buyer Two', offer_price: 300000, status: 'Sent for Signature', signwell_status: 'Awaiting Buyer Signature' },
      { id: 'offer-legacy', property_address: '456 Oak St', buyer_name: 'Buyer Three', buyer2_legacy_name: 'Legacy Buyer Four' }
    ], error: null }
  });

  const workspace = await loadAgentWorkspace(client, 'owner-a', {fetchImpl: client.historyFetch});
  assert.equal(workspace.profile.agent_name, 'Alex Agent');
  assert.equal(workspace.offers[0].buyer_name, 'Buyer One');
  assert.equal(workspace.offers[0].buyer2_name, 'Buyer Two');
  assert.equal(workspace.offers[1].buyer2_name, 'Legacy Buyer Four');
  assert.equal('buyer2_legacy_name' in workspace.offers[1], false);
  assert.equal(workspace.iabsDocument.original_filename, 'Brokerage_IABS.pdf');
  assert.equal(workspace.iabsLoadError, false);
  assert.equal(workspace.subscription.plan, 'agent_pro');
  assert.equal(workspace.subscriptionLoadError, false);
  assert.equal(workspace.hasMoreOffers, false);
  assert.deepEqual(client.calls.map(({ table }) => table).sort(), ['hof_agent_documents', 'hof_agent_profile_aliases', 'hof_agent_profiles', 'hof_profiles']);

  const account = client.calls.find(({ table }) => table === 'hof_profiles');
  assert.equal(account.columns, 'id,email,role');
  assert.deepEqual(account.filters, [['eq', 'id', 'owner-a']]);
  const profile = client.calls.find(({ table }) => table === 'hof_agent_profiles');
  assert.deepEqual(profile.filters, [['eq', 'user_id', 'owner-a']]);
  for(const column of ['brokerage_license','preferred_title_company','preferred_escrow_agent','preferred_escrow_address','default_option_fee','default_option_days','default_earnest_amount','default_title_payer','default_survey_choice','default_survey_if_rejected_paid_by'])assert.ok(profile.columns.split(',').includes(column));
  const profileAlias = client.calls.find(({ table }) => table === 'hof_agent_profile_aliases');
  assert.equal(profileAlias.columns, 'canonical_user_id');
  assert.deepEqual(profileAlias.filters, [['eq', 'login_user_id', 'owner-a']]);
  assert.equal(client.historyRequests[0].options.headers.Authorization, 'Bearer test-agent-token');
  assert.equal(client.historyRequests[0].options.method, 'GET');
  assert.equal(new URL(client.historyRequests[0].url).searchParams.get('view'), 'summary');
  const document = client.calls.find(({ table }) => table === 'hof_agent_documents');
  assert.equal(document.columns, 'original_filename,byte_size,updated_at');
  assert.deepEqual(document.filters, [['eq', 'user_id', 'owner-a'], ['eq', 'document_type', 'iabs']]);
  assert.doesNotMatch(document.columns, /storage_path|storage_bucket|signed_url/);
  const subscription = client.historyRequests.find(({options}) => options.method === 'POST');
  assert.equal(subscription.options.headers.Authorization, 'Bearer test-agent-token');
  assert.deepEqual(JSON.parse(subscription.options.body), {action: 'load_agent_subscription'});
  assert.deepEqual(workspace.subscription, {plan: 'agent_pro', status: 'trialing'});
  assert.equal(client.calls.some(({table}) => table === 'hof_subscriptions'), false);
});

test('profile refresh reads account details without loading another offer page', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'owner-a', email: 'agent@example.com', role: 'agent' }, error: null },
    hof_agent_profiles: { data: { agent_name: 'Alex Agent' }, error: null },
    hof_agent_documents: { data: null, error: null },
    hof_subscriptions: { data: { plan: 'agent_pro', status: 'active' }, error: null }
  });
  const workspace = await loadAgentWorkspace(client, 'owner-a', { includeOffers: false, fetchImpl: client.historyFetch });
  assert.equal(workspace.profile.agent_name, 'Alex Agent');
  assert.equal(workspace.subscription.status, 'active');
  assert.equal('offers' in workspace, false);
  assert.deepEqual(client.calls.map(({ table }) => table).sort(), [
    'hof_agent_documents', 'hof_agent_profile_aliases', 'hof_agent_profiles', 'hof_profiles'
  ]);
});

test('loads canonical agent profile fields for an approved alternate sign-in', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'alias-user', email: 'agent@example.com', role: 'agent' }, error: null },
    hof_agent_profile_aliases: { data: { canonical_user_id: 'canonical-user' }, error: null },
    hof_agent_profiles: { data: { agent_name: 'Alex Agent' }, error: null },
    hof_agent_documents: { data: null, error: null },
    hof_subscriptions: { data: null, error: null }
  });
  const workspace = await loadAgentWorkspace(client, 'alias-user', { includeOffers: false, fetchImpl: client.historyFetch });
  assert.equal(workspace.profile.agent_name, 'Alex Agent');
  assert.deepEqual(client.calls.find(({ table }) => table === 'hof_agent_profiles').filters, [['eq', 'user_id', 'canonical-user']]);
});

test('detects an additional recent-offer page while keeping the first page bounded', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'owner-a', email: 'agent@example.com', role: 'agent' }, error: null },
    hof_agent_profiles: { data: {}, error: null },
    hof_agent_documents: { data: null, error: null },
    hof_subscriptions: { data: null, error: null },
    hof_offers: { data: Array.from({ length: 26 }, (_, index) => ({ id: `offer-${index}` })), error: null }
  });
  const workspace = await loadAgentWorkspace(client, 'owner-a', {fetchImpl: client.historyFetch});
  assert.equal(workspace.offers.length, 25);
  assert.equal(workspace.hasMoreOffers, true);
});

test('loads one owner-scoped older-offer page and reports whether another page remains', async () => {
  const rows = Array.from({ length: 26 }, (_, index) => ({ id: `offer-${index + 25}` }));
  const client = queryClient({ hof_offers: { data: rows, error: null } });
  const page = await loadMoreAgentOffers(client, 'owner-a', 25, {fetchImpl: client.historyFetch});
  assert.equal(page.offers.length, 25);
  assert.equal(page.offers[0].id, 'offer-25');
  assert.equal(page.offers.at(-1).id, 'offer-49');
  assert.equal(page.hasMoreOffers, true);
  assert.deepEqual(client.calls, []);
  assert.equal(new URL(client.historyRequests[0].url).searchParams.get('offset'), '25');
  assert.equal(new URL(client.historyRequests[0].url).searchParams.get('limit'), '25');
  assert.equal(client.historyRequests[0].options.headers.Authorization, 'Bearer test-agent-token');
});

test('rejects unsafe or overflowing older-offer offsets before querying', async () => {
  const client = queryClient();
  for (const offset of [-1, 1.5, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER - 24]) {
    await assert.rejects(loadMoreAgentOffers(client, 'owner-a', offset), /valid recent-offer offset/);
  }
  assert.equal(client.calls.length, 0);
});

test('marks the final older-offer page and hides database diagnostics', async () => {
  const client = queryClient({ hof_offers: { data: [{ id: 'offer-25' }], error: null } });
  const page = await loadMoreAgentOffers(client, 'owner-a', 25, {fetchImpl: client.historyFetch});
  assert.deepEqual(page, { offers: [{ id: 'offer-25' }], hasMoreOffers: false });
  const failure = queryClient({ hof_offers: { data: null, error: { message: 'raw private diagnostic' } } });
  await assert.rejects(loadMoreAgentOffers(failure, 'owner-a', 25, {fetchImpl: failure.historyFetch}), (error) => {
    assert.equal(error.message, 'We couldn’t load older offers. Try again.');
    assert.doesNotMatch(error.message, /raw private diagnostic/);
    return true;
  });
});

test('searches older offers including legacy co-buyer names with a narrow projection', async () => {
  const rows = Array.from({ length: OFFER_HISTORY_SEARCH_LIMIT + 1 }, (_, index) => ({ id: `match-${index}` }));
  const client = queryClient({ hof_offers: { data: rows, error: null } });
  const result = await searchAgentOffers(client, 'owner-a', 'Smith, Dallas #4');
  assert.equal(result.offers.length, OFFER_HISTORY_SEARCH_LIMIT);
  assert.equal(result.hasMoreMatches, true);
  assert.equal(result.nextOffset, OFFER_HISTORY_SEARCH_LIMIT);
  assert.deepEqual(client.calls[0].filters, [['eq', 'user_id', 'owner-a'], ['is', 'deleted_at', null]]);
  assert.equal(client.calls[0].or,
    'and(or(buyer_name.ilike.*Smith*,property_address.ilike.*Smith*,buyer2_name.ilike.*Smith*,offer_data->>buyer2.ilike.*Smith*,offer_data->>buyer2Name.ilike.*Smith*,offer_data->>offerPrice.ilike.*Smith*,status.ilike.*Smith*,signwell_status.ilike.*Smith*),or(buyer_name.ilike.*Dallas*,property_address.ilike.*Dallas*,buyer2_name.ilike.*Dallas*,offer_data->>buyer2.ilike.*Dallas*,offer_data->>buyer2Name.ilike.*Dallas*,offer_data->>offerPrice.ilike.*Dallas*,status.ilike.*Dallas*,signwell_status.ilike.*Dallas*),or(buyer_name.ilike.*4*,property_address.ilike.*4*,buyer2_name.ilike.*4*,offer_data->>buyer2.ilike.*4*,offer_data->>buyer2Name.ilike.*4*,offer_data->>offerPrice.ilike.*4*,status.ilike.*4*,signwell_status.ilike.*4*))');
  assert.deepEqual(client.calls[0].range, [0, OFFER_HISTORY_SEARCH_LIMIT]);
  assert.equal(client.calls[0].columns, 'id,property_address,buyer_name,buyer2_name,buyer2_current_name:offer_data->>buyer2,buyer2_legacy_name:offer_data->>buyer2Name,offer_price,legacy_offer_price:offer_data->>offerPrice,status,signwell_status,created_at,last_updated');
  assert.doesNotMatch(client.calls[0].columns, /buyer_email|signwell_document_id|(?:^|,)offer_data(?:,|$)/);
});

test('searches older offers by the displayed date while preserving owner scope', async () => {
  const dateSearch = parseOfferDateSearch('Jordan October 26, 2026', new Date(2026, 0, 1));
  assert.ok(dateSearch);
  const client = queryClient({ hof_offers: { data: [], error: null } });
  await searchAgentOffers(client, 'owner-a', 'Jordan October 26, 2026');
  const query = client.calls[0];
  assert.deepEqual(query.filters, [['eq', 'user_id', 'owner-a'], ['is', 'deleted_at', null]]);
  assert.match(query.or, /buyer_name\.ilike\.\*Jordan\*/);
  assert.ok(query.or.includes(`last_updated.gte."${dateSearch.start}"`));
  assert.ok(query.or.includes(`last_updated.lt."${dateSearch.end}"`));
  assert.match(query.or, /last_updated\.is\.null,created_at\.gte\."/);
  assert.doesNotMatch(query.columns, /buyer_email|signwell_document_id|(?:^|,)offer_data(?:,|$)/);
});

test('expands visible completion terms once while keeping other terms required on the same offer', async () => {
  const client = queryClient({hof_offers:{data:[],error:null}});
  await searchAgentOffers(client,'owner-a','Smith signatures complete');
  const query=client.calls[0];
  assert.ok(query.or.startsWith('and(or(buyer_name.ilike.*Smith*,'));
  assert.match(query.or,/fully\[\[:space:\]_-\]\+signed/);
  assert.equal(query.or.match(/signwell_status\.imatch/g).length,1);
  assert.match(query.or,/and\(or\(signwell_status\.is\.null,signwell_status\.eq\.""\),status\.imatch/);
  assert.match(query.or,/or\(and\(or\(buyer_name\.ilike\.\*signatures\*/);
  assert.deepEqual(query.filters,[['eq','user_id','owner-a'],['is','deleted_at',null]]);
  assert.deepEqual(query.range,[0,OFFER_HISTORY_SEARCH_LIMIT]);
  assert.doesNotMatch(query.columns,/buyer_email|signwell_document_id/);
});

test('serializes fixed completion regexes through the real SDK and preserves date/pagination constraints', async () => {
  let requestUrl;
  const client=createClient('https://example.supabase.co','test-anon-key',{global:{fetch:async url=>{
    requestUrl=new URL(url);return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});
  }}});
  await searchAgentOffers(client,'owner-a','Buyer Signatures Complete 2026-10-26',{offset:100});
  assert.equal(requestUrl.searchParams.getAll('or').length,1);
  const filter=requestUrl.searchParams.get('or');
  assert.match(filter,/signwell_status\.imatch\."\^/);
  assert.match(filter,/last_updated\.gte\."/);
  assert.match(filter,/last_updated\.is\.null,created_at\.gte\."/);
  assert.equal(requestUrl.searchParams.get('user_id'),'eq.owner-a');
  assert.equal(requestUrl.searchParams.get('deleted_at'),'is.null');
  assert.equal(requestUrl.searchParams.get('offset'),'100');
  assert.equal(requestUrl.searchParams.get('limit'),'101');
});

test('repeated completion terms keep a bounded fixed expansion and raw searches remain literal', async () => {
  const client=queryClient({hof_offers:{data:[],error:null}});
  await searchAgentOffers(client,'owner-a','complete complete complete');
  assert.equal(client.calls[0].or.match(/signwell_status\.imatch/g).length,1);
  await searchAgentOffers(client,'owner-a','Smith),signwell_status.imatch.*');
  assert.doesNotMatch(client.calls[1].or,/signwell_status\.imatch/);
  assert.match(client.calls[1].or,/buyer_name\.ilike\.\*imatch\*/);
});

test('parses explicit date formats and rejects impossible dates', () => {
  const now = new Date(2026, 0, 1);
  assert.deepEqual(parseOfferDateSearch('10/26/2026', now), parseOfferDateSearch('2026-10-26', now));
  assert.deepEqual(parseOfferDateSearch('October 26, 2026', now), parseOfferDateSearch('2026-10-26', now));
  assert.equal(parseOfferDateSearch('February 31, 2026', now), null);
  assert.equal(parseOfferDateSearch('October 26', now).remainingTerm, '');
});

test('searches historical offer amounts through the visible offer-price answer', async () => {
  const client = queryClient({ hof_offers: { data: [], error: null } });
  await searchAgentOffers(client, 'owner-a', '300000');
  assert.match(client.calls[0].or, /offer_data->>offerPrice\.ilike\.\*300000\*/);
  assert.deepEqual(client.calls[0].filters, [['eq', 'user_id', 'owner-a'], ['is', 'deleted_at', null]]);
  assert.doesNotMatch(client.calls[0].or, /buyer_email|packet|signwell_document_id/);
});

test('older-offer search requires each token including delivery aliases to match', async () => {
  const client = queryClient({ hof_offers: { data: [], error: null } });
  await searchAgentOffers(client, 'owner-a', 'Jordan Dallas email');
  const query = client.calls[0].or;
  assert.match(query, /^and\(or\(buyer_name\.ilike\.\*Jordan\*/);
  assert.match(query, /or\(buyer_name\.ilike\.\*Dallas\*/);
  assert.match(query, /or\(buyer_name\.ilike\.\*email\*/);
  assert.ok(query.endsWith(',signwell_status.in.("Email Delivery Bounced","Bounced")))'));
  assert.doesNotMatch(query, /buyer_email|email\.ilike/);
});

test('serializes cross-field historical search as one valid Supabase logical filter', async () => {
  let requestUrl;
  const client = createClient('https://example.supabase.co', 'test-anon-key', {
    global: {
      fetch: async url => {
        requestUrl = new URL(url);
        return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
    }
  });

  await searchAgentOffers(client, 'owner-a', 'Jordan Dallas');

  assert.equal(requestUrl.pathname, '/rest/v1/hof_offers');
  assert.equal(requestUrl.searchParams.getAll('or').length, 1);
  assert.equal(requestUrl.searchParams.get('or'), '(and(or(buyer_name.ilike.*Jordan*,property_address.ilike.*Jordan*,buyer2_name.ilike.*Jordan*,offer_data->>buyer2.ilike.*Jordan*,offer_data->>buyer2Name.ilike.*Jordan*,offer_data->>offerPrice.ilike.*Jordan*,status.ilike.*Jordan*,signwell_status.ilike.*Jordan*),or(buyer_name.ilike.*Dallas*,property_address.ilike.*Dallas*,buyer2_name.ilike.*Dallas*,offer_data->>buyer2.ilike.*Dallas*,offer_data->>buyer2Name.ilike.*Dallas*,offer_data->>offerPrice.ilike.*Dallas*,status.ilike.*Dallas*,signwell_status.ilike.*Dallas*)))');
  assert.equal(requestUrl.searchParams.get('user_id'), 'eq.owner-a');
  assert.equal(requestUrl.searchParams.get('deleted_at'), 'is.null');
});

test('serializes an exact historical offer-date search through the existing Supabase query', async () => {
  let requestUrl;
  const client = createClient('https://example.supabase.co', 'test-anon-key', {
    global: {
      fetch: async url => {
        requestUrl = new URL(url);
        return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
    }
  });
  const dateSearch = parseOfferDateSearch('2026-10-26', new Date(2026, 0, 1));
  await searchAgentOffers(client, 'owner-a', '2026-10-26');
  assert.equal(requestUrl.pathname, '/rest/v1/hof_offers');
  assert.equal(requestUrl.searchParams.get('user_id'), 'eq.owner-a');
  assert.equal(requestUrl.searchParams.get('deleted_at'), 'is.null');
  const filter = requestUrl.searchParams.get('or');
  assert.ok(filter.includes(`last_updated.gte."${dateSearch.start}"`));
  assert.ok(filter.includes(`last_updated.lt."${dateSearch.end}"`));
  assert.ok(filter.includes('last_updated.is.null,created_at.gte."'));
  assert.ok(filter.includes(`created_at.lt."${dateSearch.end}"`));
});

test('historical search preserves the canonical co-buyer column before interview fallbacks', async () => {
  const rows = [
    { id: 'column', buyer2_name: ' QA Column ', buyer2_current_name: 'QA Interview', buyer2_legacy_name: 'QA Legacy' },
    { id: 'interview', buyer2_name: ' ', buyer2_current_name: ' QA Interview ', buyer2_legacy_name: 'QA Legacy' },
    { id: 'legacy', buyer2_current_name: { invalid: true }, buyer2_legacy_name: ' QA Legacy ' },
    { id: 'long', buyer2_name: 'X'.repeat(500) },
  ];
  const client = queryClient({ hof_offers: { data: rows, error: null } });
  const result = await searchAgentOffers(client, 'owner-a', 'QA');
  assert.deepEqual(result.offers.map(offer => offer.buyer2_name), ['QA Column', 'QA Interview', 'QA Legacy', 'X'.repeat(200)]);
  assert.ok(client.calls[0].columns.split(',').includes('buyer2_name'));
  assert.match(client.calls[0].columns, /buyer2_current_name:offer_data->>buyer2/);
  assert.match(client.calls[0].or, /buyer2_name\.ilike\.\*QA\*/);
  assert.ok(result.offers.every(offer => !('buyer2_current_name' in offer) && !('buyer2_legacy_name' in offer)));
});

test('normalizes legacy co-buyer names on recent and historical offer pages', async () => {
  const recentClient = queryClient({ hof_offers: { data: [
    { id: 'recent', buyer_name: ' Buyer Name ', buyer2_legacy_name: ' Legacy Co-Buyer ' },
    { id: 'whitespace-primary', buyer_name: '   ', buyer2_name: '   ', buyer2_legacy_name: ' Legacy Fallback ' },
    { id: 'primary-wins', buyer2_name: ' Current Name ', buyer2_legacy_name: 'Older Name' },
    { id: 'both-empty', buyer_name: '\t ', buyer2_name: '   ', buyer2_legacy_name: '  ' },
    { id: 'name-omitted' }
  ], error: null } });
  const recent = await loadMoreAgentOffers(recentClient, 'owner-a', 25, {fetchImpl: recentClient.historyFetch});
  assert.equal(recent.offers[0].buyer_name, 'Buyer Name');
  assert.equal(recent.offers[0].buyer2_name, 'Legacy Co-Buyer');
  assert.equal(recent.offers[1].buyer_name, '');
  assert.equal(recent.offers[1].buyer2_name, 'Legacy Fallback');
  assert.equal(recent.offers[2].buyer2_name, 'Current Name');
  assert.equal(recent.offers[3].buyer_name, '');
  assert.equal(recent.offers[3].buyer2_name, '');
  assert.equal('buyer2_legacy_name' in recent.offers[0], false);
  assert.equal('buyer_name' in recent.offers[4], false);

  const historyClient = queryClient({ hof_offers: { data: [{ id: 'history', buyer_name: ' Historical Buyer ', buyer2_name: '  ', buyer2_legacy_name: 'Historical Co-Buyer' }], error: null } });
  const history = await searchAgentOffers(historyClient, 'owner-a', 'Historical');
  assert.equal(history.offers[0].buyer_name, 'Historical Buyer');
  assert.equal(history.offers[0].buyer2_name, 'Historical Co-Buyer');
  assert.equal('buyer2_legacy_name' in history.offers[0], false);
});

test('recovers legacy offer prices from the narrow summary projection', async () => {
  const client = queryClient({ hof_offers: { data: [
    { id: 'legacy', offer_price: null, legacy_offer_price: '325000.5' },
    { id: 'current-wins', offer_price: 400000, legacy_offer_price: '325000.5' },
    { id: 'invalid-current-fallback', offer_price: 'invalid', legacy_offer_price: '425000' },
    { id: 'no-valid-price', offer_price: 0, legacy_offer_price: 'unknown' }
  ], error: null } });
  const result = await loadMoreAgentOffers(client, 'owner-a', 25, {fetchImpl: client.historyFetch});
  assert.deepEqual(result.offers.map(offer => offer.offer_price), [325000.5, 400000, 425000, 0]);
  assert.ok(result.offers.every(offer => !Object.hasOwn(offer, 'legacy_offer_price')));
});

test('loads the next stable older-offer search page from its offset', async () => {
  const offset = OFFER_HISTORY_SEARCH_LIMIT;
  const rows = Array.from({ length: OFFER_HISTORY_SEARCH_LIMIT + 1 }, (_, index) => ({ id: `match-${index + offset}` }));
  const client = queryClient({ hof_offers: { data: rows, error: null } });
  const result = await searchAgentOffers(client, 'owner-a', 'Smith Dallas', { offset });
  assert.equal(result.offers[0].id, `match-${offset}`);
  assert.equal(result.offers.at(-1).id, `match-${offset + OFFER_HISTORY_SEARCH_LIMIT - 1}`);
  assert.equal(result.nextOffset, offset + OFFER_HISTORY_SEARCH_LIMIT);
  assert.equal(result.hasMoreMatches, true);
  assert.deepEqual(client.calls[0].range, [offset, offset + OFFER_HISTORY_SEARCH_LIMIT]);
  assert.deepEqual(client.calls[0].filters, [['eq', 'user_id', 'owner-a'], ['is', 'deleted_at', null]]);
});

test('rejects invalid older-offer search offsets before querying', async () => {
  const client = queryClient();
  for (const offset of [-1, 1.5, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER - OFFER_HISTORY_SEARCH_LIMIT + 1]) {
    await assert.rejects(searchAgentOffers(client, 'owner-a', 'Smith', { offset }), /valid older-offer search offset/);
  }
  assert.equal(client.calls.length, 0);
});

test('rejects empty older-offer searches and hides search query diagnostics', async () => {
  const client = queryClient({ hof_offers: { data: null, error: { message: 'raw private diagnostic' } } });
  await assert.rejects(searchAgentOffers(client, 'owner-a', ' , % _ '), /Enter a search term/);
  assert.equal(client.calls.length, 0);
  await assert.rejects(searchAgentOffers(client, 'owner-a', 'Smith'), (error) => {
    assert.equal(error.message, 'We couldn’t search older offers. Try again.');
    assert.doesNotMatch(error.message, /raw private diagnostic/);
    return true;
  });
});

test('bounds long historical search text before tokenizing and querying', async () => {
  const client = queryClient({ hof_offers: { data: [], error: null } });
  const originalNormalize = String.prototype.normalize;
  let normalizedInputLength = 0;
  String.prototype.normalize = function (...args) {
    normalizedInputLength = this.length;
    return originalNormalize.apply(this, args);
  };
  try {
    await searchAgentOffers(client, 'owner-a', `Jordan ${'Dallas '.repeat(5000)}`);
  } finally {
    String.prototype.normalize = originalNormalize;
  }
  assert.equal(normalizedInputLength, 160, 'normalization work stops at the input limit');
  assert.match(client.calls[0].or, /buyer_name\.ilike\.\*Jordan\*/);
});

test('turns punctuation into plain search words before building a PostgREST filter', async () => {
  const client = queryClient({ hof_offers: { data: [], error: null } });
  await searchAgentOffers(client, 'owner-a', 'O\'Neil, Smith (x).foo');
  assert.match(client.calls[0].or, /or\(buyer_name\.ilike\.\*O\*/);
  for (const token of ['Neil', 'Smith', 'x', 'foo']) {
    assert.match(client.calls[0].or, new RegExp(`or\\(buyer_name\\.ilike\\.\\*${token}\\*`));
  }
  assert.doesNotMatch(client.calls[0].or, /\*O\*Neil\*Smith/);
});

test('searches historical bounced invitations when the term names email delivery', async () => {
  const client = queryClient({ hof_offers: { data: [], error: null } });
  await searchAgentOffers(client, 'owner-a', 'email bounced');
  assert.match(client.calls[0].or, /signwell_status\.in\.\("Email Delivery Bounced","Bounced"\)/);
});

test('keeps delivery aliases inside each historical-search token group', async () => {
  const requests = [];
  const client = createClient('https://example.supabase.co', 'test-anon-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async url => {
      requests.push(new URL(url));
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    } }
  });
  await searchAgentOffers(client, 'owner-a', 'Jordan bounced');
  const query = requests[0];
  const filter = query.searchParams.get('or');
  const fields = ['buyer_name', 'property_address', 'buyer2_name', 'offer_data->>buyer2', 'offer_data->>buyer2Name', 'offer_data->>offerPrice', 'status', 'signwell_status'];
  const jordanGroup = fields.map(field => `${field}.ilike.*Jordan*`).join(',');
  const bouncedGroup = fields.map(field => `${field}.ilike.*bounced*`).join(',');
  assert.equal(filter, `(and(or(${jordanGroup}),or(${bouncedGroup},signwell_status.in.("Email Delivery Bounced","Bounced"))))`);
  assert.equal(query.searchParams.get('user_id'), 'eq.owner-a');
  assert.equal(query.searchParams.get('deleted_at'), 'is.null');
});

test('appends older offers once and refuses to mix pages across accounts', () => {
  const current = { account: { userId: 'owner-a' }, offers: [{ id: 'offer-1' }], hasMoreOffers: true };
  const appended = appendOfferPageForAccount(current, {
    offers: [{ id: 'offer-1' }, { id: 'offer-2' }], hasMoreOffers: false
  }, 'owner-a');
  assert.deepEqual(appended.offers, [{ id: 'offer-1' }, { id: 'offer-2' }]);
  assert.equal(appended.hasMoreOffers, false);
  assert.equal(appendOfferPageForAccount(current, { offers: [{ id: 'other-owner-offer' }] }, 'owner-b'), current);
});

test('does not query agent records for missing or unsupported accounts', async () => {
  for (const account of [null, { id: 'owner-a', email: 'investor@example.com', role: 'investor' }]) {
    const client = queryClient({ hof_profiles: { data: account, error: null } });
    await assert.rejects(loadAgentWorkspace(client, 'owner-a', {fetchImpl: client.historyFetch}), account ? /available to agent accounts/ : /finish setting up your account/);
    assert.deepEqual(client.calls.map(({ table }) => table), ['hof_profiles']);
  }
});

test('fails closed when the profile identity does not match the signed-in user', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'owner-b', email: 'different-agent@example.com', role: 'agent' }, error: null }
  });
  await assert.rejects(loadAgentWorkspace(client, 'owner-a', {fetchImpl: client.historyFetch}), (error) => {
    assert.equal(error.message, 'We couldn’t verify your agent workspace. Sign out and sign in again.');
    assert.doesNotMatch(error.message, /different-agent@example/);
    return true;
  });
  assert.deepEqual(client.calls.map(({ table }) => table), ['hof_profiles']);
});

test('returns a customer-safe error when an owner-scoped read fails', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'owner-a', email: 'agent@example.com', role: 'agent' }, error: null },
    hof_agent_profiles: { data: {}, error: null },
    hof_offers: { data: null, error: { message: 'raw database diagnostic' } }
  });
  await assert.rejects(loadAgentWorkspace(client, 'owner-a', {fetchImpl: client.historyFetch}), (error) => {
    assert.equal(error.message, 'We couldn’t load your agent workspace. Refresh to try again.');
    assert.doesNotMatch(error.message, /raw database diagnostic/);
    return true;
  });
});

test('bounds initial workspace reads and aborts sibling Supabase requests', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'owner-a', email: 'agent@example.com', role: 'agent' }, error: null },
    hof_agent_profiles: new Promise(() => {}),
    hof_agent_documents: { data: null, error: null },
    hof_subscriptions: { data: null, error: null },
    hof_offers: { data: [], error: null }
  });

  await assert.rejects(loadAgentWorkspace(client, 'owner-a', { timeoutMs: 5, fetchImpl: client.historyFetch }), (error) => {
    assert.equal(error.code, 'workspace_read_timeout');
    assert.equal(error.message, 'Your agent workspace took too long to load. Check your connection and refresh to try again.');
    return true;
  });
  const reads = client.calls.filter(({ table }) => table !== 'hof_profiles');
  assert.equal(reads.length, 3);
  assert.ok(client.historyRequests.every(({options}) => options.signal.aborted));
  assert.ok(reads.every(({ signal }) => signal?.aborted), 'all parallel profile, offer, IABS, and subscription reads are aborted');
});

test('bounds older-offer and activity reads with their own retry guidance', async () => {
  for (const [table, run, message] of [
    ['hof_offers', client => searchAgentOffers(client, 'owner-a', 'older buyer', { timeoutMs: 5 }),
      'Searching older offers took too long. Check your connection and try again.']
  ]) {
    const client = queryClient({ [table]: new Promise(() => {}) });
    await assert.rejects(run(client), (error) => {
      assert.equal(error.code, 'workspace_read_timeout');
      assert.equal(error.message, message);
      return true;
    });
    assert.equal(client.calls[0].signal?.aborted, true);
  }
  const history = queryClient({hof_offers: new Promise(() => {})});
  await assert.rejects(loadMoreAgentOffers(history, 'owner-a', 25, {timeoutMs: 5, fetchImpl: history.historyFetch}),
    /Loading older offers took too long/);
  assert.equal(history.historyRequests[0].options.signal.aborted, true);
  const pendingActivity = activityApi([], { fetchImpl: () => new Promise(() => {}) });
  await assert.rejects(loadOfferActivityPage(queryClient(), 'owner-a', 'offer-1', { timeoutMs: 5, fetchImpl: pendingActivity.fetchImpl }), (error) => {
    assert.equal(error.code, 'workspace_read_timeout');
    assert.equal(error.message, 'Loading this offer’s activity took too long. Check your connection and try again.');
    return true;
  });
});

test('keeps offers available and exposes retry state when the IABS status read fails', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'owner-a', email: 'agent@example.com', role: 'agent' }, error: null },
    hof_agent_profiles: { data: {}, error: null },
    hof_offers: { data: [{ id: 'offer-1' }], error: null },
    hof_agent_documents: { data: null, error: { message: 'private storage schema detail' } }
  });
  const workspace = await loadAgentWorkspace(client, 'owner-a', {fetchImpl: client.historyFetch});
  assert.deepEqual(workspace.offers, [{ id: 'offer-1' }]);
  assert.equal(workspace.iabsDocument, null);
  assert.equal(workspace.iabsLoadError, true);
});

test('reports no saved IABS only after a successful owner-scoped empty read', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'owner-a', email: 'agent@example.com', role: 'agent' }, error: null },
    hof_agent_profiles: { data: {}, error: null },
    hof_offers: { data: [], error: null },
    hof_agent_documents: { data: null, error: null }
  });
  const workspace = await loadAgentWorkspace(client, 'owner-a', {fetchImpl: client.historyFetch});
  assert.equal(workspace.iabsDocument, null);
  assert.equal(workspace.iabsLoadError, false);
});

test('loads the first stable offer-activity page with allowlisted labels and statuses', async () => {
  const data = Array.from({ length: 10 }, (_, index) => ({
    id: `event-${index + 1}`, event_type: index ? 'contains private event label' : 'signwell_status_refresh',
    status: index ? 'buyer@example.test' : 'Partially Signed', created_at: `2026-10-${String(22 - index).padStart(2, '0')}T10:00:00Z`,
    message: 'private detail', metadata: { buyer_email: 'buyer@example.test' }
  }));
  const api = activityApi(data, { hasMore: true });
  const client = queryClient();
  const page = await loadOfferActivityPage(client, 'owner-a', 'offer-1', { fetchImpl: api.fetchImpl });
  const events = page.events;
  assert.equal(events.length, 10);
  assert.equal(page.hasMore, true);
  assert.equal(page.nextOffset, 10);
  assert.equal(events[0].label, 'Signing status refreshed');
  assert.equal(events[0].status, 'Partially Signed');
  assert.equal(events[0].createdAt, '2026-10-22T10:00:00Z');
  assert.equal(events[1].label, 'Offer activity');
  assert.equal(events[1].status, '');
  assert.doesNotMatch(JSON.stringify(events), /buyer@example|private detail/);
  assert.equal(client.calls.length, 0);
  assert.equal(api.requests[0].url, 'https://www.homeofferflow.com/api/admin-dashboard?scope=agent_offer_activity_timeline&offer_id=offer-1&offset=0&page_size=10');
  assert.equal(api.requests[0].options.headers.Authorization, 'Bearer test-agent-token');
  assert.equal(api.requests[0].options.method, 'GET');
  assert.equal(api.requests[0].options.body, undefined);
});

test('refreshes the same agent session once when offer activity returns 401', async () => {
  const client = queryClient();
  const authCalls = [];
  const authorizations = [];
  client.auth.refreshSession = async () => {
    authCalls.push('refreshSession');
    return { data: { session: { access_token: 'refreshed-token', user: { id: 'owner-a' } } }, error: null };
  };
  client.auth.getSession = async () => {
    authCalls.push('getSession');
    return { data: { session: { access_token: 'expired-token', user: { id: 'owner-a' } } }, error: null };
  };
  let requests = 0;
  const api = activityApi([{ id: 'event-1', event_type: 'resume_clicked', created_at: '2026-10-22T10:00:00Z' }], {
    fetchImpl: async (_url, options) => {
      requests += 1;
      authorizations.push(options.headers.Authorization);
      return requests === 1
        ? { ok: false, status: 401, json: async () => ({ error: 'expired' }) }
        : { ok: true, status: 200, json: async () => ({ offerId: 'offer-1', events: [{ id: 'event-1', event_type: 'resume_clicked', created_at: '2026-10-22T10:00:00Z' }], nextOffset: 1, hasMore: false }) };
    }
  });
  const page = await loadOfferActivityPage(client, 'owner-a', 'offer-1', { fetchImpl: api.fetchImpl });
  assert.deepEqual(page.events.map(event => event.id), ['event-1']);
  assert.deepEqual(authorizations, ['Bearer expired-token', 'Bearer refreshed-token']);
  assert.deepEqual(authCalls, ['getSession', 'getSession', 'refreshSession']);
  assert.equal(api.requests[0].url, api.requests[1].url);
  assert.equal(requests, 2);
});

test('does not retry offer activity after the session changes accounts', async () => {
  const client = queryClient();
  let requests = 0;
  client.auth.refreshSession = async () => ({
    data: { session: { access_token: 'other-account-token', user: { id: 'owner-b' } } }, error: null
  });
  const api = activityApi([], { fetchImpl: async () => {
    requests += 1;
    return { ok: false, status: 401, json: async () => ({ error: 'expired' }) };
  } });
  await assert.rejects(loadOfferActivityPage(client, 'owner-a', 'offer-1', { fetchImpl: api.fetchImpl }), /Your account changed before the offer activity loaded/);
  assert.equal(requests, 1);
});

test('loads older offer activity from its cursor and signals the final page', async () => {
  const api = activityApi([
      { id: 'event-11', event_type: 'resume_retry_succeeded', status: 'complete', created_at: '2026-10-10T10:00:00Z' },
      { id: 'event-12', event_type: 'terms_reuse_clicked', status: 'sent', created_at: '2026-10-09T10:00:00Z' }
  ]);
  const page = await loadOfferActivityPage(queryClient(), 'owner-a', 'offer-1', { offset: 10, fetchImpl: api.fetchImpl });
  assert.deepEqual(page.events.map(event => event.id), ['event-11', 'event-12']);
  assert.equal(page.hasMore, false);
  assert.equal(page.nextOffset, 12);
  const params = new URL(api.requests[0].url).searchParams;
  assert.equal(params.get('offset'), '10');
  assert.equal(params.get('page_size'), '10');
});

test('rejects unsafe or overflowing offer-activity offsets before querying', async () => {
  const client = queryClient();
  for (const offset of [-1, 1.5, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER - 9]) {
    await assert.rejects(loadOfferActivityPage(client, 'owner-a', 'offer-1', { offset }), /valid activity page/);
  }
  assert.equal(client.calls.length, 0);
});

test('does not display a response for another offer or an unconfirmed page', async () => {
  for (const page of [
    { offerId: 'another-offer', events: [], nextOffset: 0, hasMore: false },
    { offerId: 'offer-1', events: [] },
    { offerId: 'offer-1', events: [], nextOffset: 0, hasMore: true },
  ]) {
    const fetchImpl = async () => ({ ok: true, json: async () => page });
    await assert.rejects(loadOfferActivityPage(queryClient(), 'owner-a', 'offer-1', { fetchImpl }), /load this offer’s activity/);
  }
});

test('merges refreshed and older activity without duplicates and keeps server order', () => {
  const current = [
    { id: 'event-b', label: 'Older', status: '', date: 'Oct 20', createdAt: '2026-10-20T10:00:00Z' },
    { id: 'event-a', label: 'Same-time later ID', status: '', date: 'Oct 21', createdAt: '2026-10-21T10:00:00Z' }
  ];
  const refreshed = [
    { id: 'event-c', label: 'Newest', status: '', date: 'Oct 22', createdAt: '2026-10-22T10:00:00Z' },
    { id: 'event-a', label: 'Updated label', status: 'Sent', date: 'Oct 21', createdAt: '2026-10-21T10:00:00Z' },
    { id: 'event-0', label: 'Same-time earlier ID', status: '', date: 'Oct 21', createdAt: '2026-10-21T10:00:00Z' }
  ];
  const merged = mergeOfferActivityEvents(current, refreshed);
  assert.deepEqual(merged.map(event => event.id), ['event-c', 'event-a', 'event-0', 'event-b']);
  assert.equal(merged.find(event => event.id === 'event-a').label, 'Updated label');
});

test('keeps the original offer-activity array helper compatible', async () => {
  const api = activityApi([
    { id: 'event-1', event_type: 'resume_clicked', status: 'viewed', created_at: '2026-10-22T10:00:00Z' }
  ]);
  const events = await loadOfferActivity(queryClient(), 'owner-a', 'offer-1', { fetchImpl: api.fetchImpl });
  assert.deepEqual(events.map(event => event.id), ['event-1']);
});

test('turns offer activity errors into a safe retry message', async () => {
  const api = activityApi([], { fetchImpl: async () => ({ ok: false, json: async () => ({ error: 'private diagnostic' }) }) });
  await assert.rejects(loadOfferActivity(queryClient(), 'owner-a', 'offer-1', { fetchImpl: api.fetchImpl }), (error) => {
    assert.equal(error.message, 'We couldn’t load this offer’s activity. Try again.');
    assert.doesNotMatch(error.message, /private diagnostic/);
    return true;
  });
});

test('explains session recovery when offer activity returns an expired-session response', async () => {
  const api = activityApi([], { fetchImpl: async () => ({
    ok: false,
    status: 401,
    json: async () => ({ error: 'private authentication diagnostic' })
  }) });
  await assert.rejects(loadOfferActivityPage(queryClient(), 'owner-a', 'offer-1', { fetchImpl: api.fetchImpl }), (error) => {
    assert.equal(error.message, 'Your session expired. Sign out and sign in again, then retry.');
    assert.doesNotMatch(error.message, /private authentication diagnostic/);
    return true;
  });
});

test('keeps account data usable and exposes retry state when subscription reads fail', async () => {
  const client = queryClient({
    hof_profiles: { data: { id: 'owner-a', email: 'agent@example.com', role: 'agent' }, error: null },
    hof_agent_profiles: { data: {}, error: null },
    hof_offers: { data: [{ id: 'offer-1' }], error: null },
    hof_agent_documents: { data: null, error: null },
    hof_subscriptions: { data: null, error: { message: 'Stripe billing details' } }
  });
  const workspace = await loadAgentWorkspace(client, 'owner-a', {fetchImpl: client.historyFetch});
  assert.equal(workspace.subscription, null);
  assert.equal(workspace.subscriptionLoadError, true);
  assert.deepEqual(workspace.offers, [{ id: 'offer-1' }]);
});

test('retains failed optional-read snapshots only for the same account', () => {
  const previous = {
    account: { userId: 'owner-a' },
    offers: [{ id: 'offer-1' }],
    hasMoreOffers: true,
    iabsDocument: { original_filename: 'Brokerage_IABS.pdf' },
    subscription: { plan: 'agent_pro', status: 'active' }
  };
  const partialFailure = {
    account: { userId: 'owner-a' },
    iabsDocument: null,
    iabsLoadError: true,
    subscription: null,
    subscriptionLoadError: true
  };

  const retained = retainWorkspaceSnapshotsOnPartialFailure(previous, partialFailure, 'owner-a');
  assert.deepEqual(retained.iabsDocument, previous.iabsDocument);
  assert.deepEqual(retained.subscription, previous.subscription);
  assert.equal(retained.iabsLoadError, true);
  assert.equal(retained.subscriptionLoadError, true);
  assert.deepEqual(retained.offers, previous.offers);
  assert.equal(retained.hasMoreOffers, true);

  const successfulEmpty = { account: { userId: 'owner-a' }, iabsDocument: null, iabsLoadError: false, subscription: null, subscriptionLoadError: false };
  assert.equal(retainWorkspaceSnapshotsOnPartialFailure(previous, successfulEmpty, 'owner-a').iabsDocument, null);
  assert.equal(retainWorkspaceSnapshotsOnPartialFailure(previous, partialFailure, 'owner-b'), partialFailure);
});

test('uses familiar plan and access labels without showing unknown database values', () => {
  assert.equal(displaySubscriptionPlan('agent_starter'), 'Agent Starter');
  assert.equal(displaySubscriptionPlan('future_plan_name'), 'Current plan');
  assert.equal(displaySubscriptionAccess('trialing'), 'Free trial active');
  assert.equal(displaySubscriptionAccess('past_due'), 'Payment needs attention');
  assert.equal(displaySubscriptionAccess('unknown_status'), 'Access status unavailable');
  assert.equal(shouldDisplaySubscriptionPlan('beta'), false);
  assert.equal(shouldDisplaySubscriptionPlan('active'), true);
});

test('formats missing offer values without exposing internal fields', () => {
  assert.equal(displayOfferAddress({}), 'Address not added');
  assert.equal(displayOfferPrice(0), 'Price not set');
  assert.equal(displayOfferPrice('invalid'), 'Price not set');
  assert.equal(displayOfferStatus({}), 'Draft - not sent');
  assert.equal(displayOfferDate('not a date'), 'Recently saved');
  assert.equal(offerStatusTone('Partially Signed'), 'pending');
  assert.equal(offerStatusTone('Awaiting Buyer Signature'), 'pending');
  assert.equal(offerStatusTone('Buyer Signatures Complete'), 'success');
  assert.equal(offerStatusTone('Expired'), 'issue');
});

test('keeps current-year dates compact and includes the year on older offer dates', () => {
  const currentYear = new Date().getFullYear();
  const currentYearDate = new Date(currentYear, 9, 26, 12);
  const previousYearDate = new Date(currentYear - 1, 9, 26, 12);
  assert.equal(displayOfferDate(currentYearDate.toISOString()), currentYearDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
  assert.equal(displayOfferDate(previousYearDate.toISOString()), previousYearDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }));
});

test('shows exact cents in valid native offer prices without rounding whole-dollar amounts', () => {
  assert.equal(displayOfferPrice(500000.55), '$500,000.55');
  assert.equal(displayOfferPrice('425000.5'), '$425,000.50');
  assert.equal(displayOfferPrice('425,000.00'), '$425,000');
  assert.equal(displayOfferPrice('1,2,34'), 'Price not set');
  assert.equal(displayOfferPrice('90071992547409.92'), 'Price not set');
});

test('shows familiar signing labels and hides unknown status values', () => {
  assert.equal(displayOfferStatus({ status: 'Generated' }), 'Draft - not sent');
  assert.equal(displayOfferStatus({ status: 'Sent for Signature' }), 'Awaiting Buyer Signature');
  assert.equal(displayOfferStatus({ status: 'Signed' }), 'Buyer Signatures Complete');
  assert.equal(displayOfferStatus({ signwell_status: 'signed', status: 'Signed' }), 'Partially Signed');
  assert.equal(displayOfferStatus({ signwell_status: 'buyer_signatures_complete' }), 'Buyer Signatures Complete');
  assert.equal(displayOfferStatus({ signwell_status: 'future_provider_state' }), 'In progress');
  assert.equal(offerStatusTone('Bounced'), 'issue');
  assert.equal(offerStatusTone('Error'), 'issue');
});

test('shows webhook email-delivery bounces as an actionable failed status', async () => {
  const bouncedOffer = { signwell_status: 'Email Delivery Bounced' };
  assert.equal(displayOfferStatus(bouncedOffer), 'Bounced');
  assert.equal(offerStatusTone(displayOfferStatus(bouncedOffer)), 'issue');
  assert.equal(hasActiveDeliveryBounce(bouncedOffer), true);

  const api = activityApi([{
    id: 'bounce-event', event_type: 'signwell_status_refresh',
    status: 'Email Delivery Bounced', created_at: '2026-10-22T10:00:00Z'
  }]);
  const page = await loadOfferActivityPage(queryClient(), 'owner-a', 'offer-1', { fetchImpl: api.fetchImpl });
  assert.equal(page.events[0].status, 'Bounced');
});

test('keeps delivery bounce warnings for active requests and hides terminal records', () => {
  assert.equal(hasActiveDeliveryBounce({status:'sent', email_delivery_bounced:true}), true);
  assert.equal(hasActiveDeliveryBounce({signwell_status:'Viewed', email_delivery_bounced:true}), true);
  for (const status of ['Buyer Signatures Complete', 'Declined', 'Expired', 'Cancelled', 'Draft - not sent']) {
    assert.equal(hasActiveDeliveryBounce({signwell_status:status, email_delivery_bounced:true}), false);
  }
  assert.equal(hasActiveDeliveryBounce({status:'sent', email_delivery_bounced:false}), false);
});

test('offers a direct continue action for drafts and a neutral open action for other statuses', () => {
  assert.equal(primaryOfferActionLabel({ status: 'Draft' }), 'Continue draft');
  assert.equal(primaryOfferActionLabel({ status: 'Generated' }), 'Continue draft');
  assert.equal(primaryOfferActionLabel({ status: 'Sent', signwell_status: 'sent' }), 'Open offer');
  assert.equal(primaryOfferActionLabel({ status: 'Complete', signwell_status: 'completed' }), 'Open offer');
  assert.equal(primaryOfferActionLabel({ status: 'Unknown status' }), 'Open offer');
});

function subscriptionWorkspaceClient() {
  return queryClient({
    hof_profiles: {data: {id: 'owner-a', email: 'agent@example.test', role: 'agent'}, error: null},
    hof_agent_profiles: {data: {agent_name: 'QA Agent'}, error: null},
    hof_offers: {data: [{id: 'offer-1'}], error: null}
  });
}

test('subscription API absence is confirmed only after a valid null response; errors preserve offers', async () => {
  for (const payload of [{ok: true, subscription: null}, {error: 'private diagnostic'},
    {ok: true}, {ok: true, subscription: []}, {ok: true, subscription: {plan: {}, status: 'active'}}]) {
    const client = subscriptionWorkspaceClient();
    const fetchImpl = async (url, options) => options.method === 'POST'
      ? {ok: !payload.error, status: payload.error ? 503 : 200, json: async () => payload}
      : client.historyFetch(url, options);
    const workspace = await loadAgentWorkspace(client, 'owner-a', {fetchImpl});
    assert.deepEqual(workspace.offers, [{id: 'offer-1'}]);
    assert.equal(workspace.subscription, null);
    assert.equal(workspace.subscriptionLoadError, payload.subscription !== null);
    assert.doesNotMatch(JSON.stringify(workspace), /private diagnostic/);
  }
});

test('subscription read refreshes an expired token once and retries only its read action', async () => {
  const client = subscriptionWorkspaceClient();let token = 'expired-token', refreshes = 0;const requests = [];
  client.auth.getSession = async () => ({data: {session: {access_token: token, user: {id: 'owner-a'}}}});
  client.auth.refreshSession = async () => { refreshes++; token = 'refreshed-token'; return client.auth.getSession(); };
  const workspace = await loadAgentWorkspace(client, 'owner-a', {includeOffers: false, fetchImpl: async (url, options) => {
    requests.push({url, options});
    return options.headers.Authorization === 'Bearer expired-token'
      ? {ok: false, status: 401}
      : {ok: true, status: 200, json: async () => ({ok: true, subscription: {plan: 'agent_pro', status: 'active', stripe_customer_id: 'private-provider-id'}})};
  }});
  assert.equal(refreshes, 1);assert.equal(requests.length, 2);
  assert.deepEqual(workspace.subscription, {plan: 'agent_pro', status: 'active'});
  for (const {options} of requests) assert.deepEqual(JSON.parse(options.body), {action: 'load_agent_subscription'});
});

test('subscription status never crosses an account switch before or after the API read', async () => {
  for (const switchBefore of [false, true]) {
    const client = subscriptionWorkspaceClient();let owner = switchBefore ? 'owner-b' : 'owner-a', requests = 0;
    client.auth.getSession = async () => ({data: {session: {access_token: 'token', user: {id: owner}}}});
    await assert.rejects(loadAgentWorkspace(client, 'owner-a', {includeOffers: false, fetchImpl: async () => {
      requests++;return {ok: true, status: 200, json: async () => {owner = 'owner-b';return {ok: true, subscription: {plan: 'agent_pro', status: 'active'}};}};
    }}), error => error.code === 'account_changed');
    assert.equal(requests, switchBefore ? 0 : 1);
  }
});

test('subscription authentication failure is not disguised as missing plan status', async () => {
  const client = subscriptionWorkspaceClient();let calls = 0;
  client.auth.refreshSession = async () => ({data: {session: null}, error: {message: 'private refresh diagnostic'}});
  await assert.rejects(loadAgentWorkspace(client, 'owner-a', {includeOffers: false, fetchImpl: async () => {
    calls++;return {ok: false, status: 401};
  }}), error => error.code === 'session_expired' && !error.message.includes('private'));
  assert.equal(calls, 1);
});

test('stalled subscription response body uses the existing workspace deadline and abort signal', async () => {
  const client = subscriptionWorkspaceClient();let requestSignal;
  await assert.rejects(loadAgentWorkspace(client, 'owner-a', {includeOffers: false, timeoutMs: 5, fetchImpl: async (_url, options) => {
    requestSignal = options.signal;return {ok: true, status: 200, json: () => new Promise(() => {})};
  }}), error => error.code === 'workspace_read_timeout');
  assert.equal(requestSignal.aborted, true);
});


test('subscription dates use the owned API read and retain only safe optional display fields', async () => {
  const client=subscriptionWorkspaceClient();
  const subscription={plan:'agent_pro',status:'active',trial_ends_at:'2026-12-12T18:00:00Z',current_period_end:'2027-01-10T18:00:00Z',cancel_at:'2027-01-09T18:00:00Z',cancel_at_period_end:true,stripe_customer_id:'private-provider-id',payment_method:'private-card',packet_limit:50};
  const result=await loadAgentWorkspace(client,'owner-a',{includeOffers:false,fetchImpl:async()=>({ok:true,status:200,json:async()=>({ok:true,subscription})})});
  assert.deepEqual(result.subscription,{plan:'agent_pro',status:'active',trial_ends_at:subscription.trial_ends_at,current_period_end:subscription.current_period_end,cancel_at:subscription.cancel_at,cancel_at_period_end:true});
  assert.doesNotMatch(JSON.stringify(result),/private-provider|private-card|packet_limit/);
});

test('malformed optional billing fields cannot imply cancellation or displace valid plan access', async () => {
  const client=subscriptionWorkspaceClient();
  const result=await loadAgentWorkspace(client,'owner-a',{includeOffers:false,fetchImpl:async()=>({ok:true,status:200,json:async()=>({ok:true,subscription:{plan:'agent_pro',status:'active',cancel_at_period_end:'false',cancel_at:{diagnostic:'private'},trial_ends_at:'x'.repeat(41),current_period_end:42}})})});
  assert.deepEqual(result.subscription,{plan:'agent_pro',status:'active'});
  assert.equal(result.subscriptionLoadError,false);
});
