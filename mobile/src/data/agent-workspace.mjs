import {OFFER_PROFILE_COLUMNS} from './offer-profile-defaults.mjs';
import {bootstrapNativeAgentAccount} from './native-account-bootstrap.mjs';
import { parseOfferMoneyEntry } from '../shared/offer-money.cjs';
import { accountChangedError, fetchWithSessionRecovery, sessionExpiredError } from '../auth/session-recovery-fetch.mjs';
import { HOME_OFFER_FLOW_ORIGIN } from '../config/service-origin.mjs';

const OFFER_COLUMNS = 'id,property_address,buyer_name,buyer2_name,buyer2_current_name:offer_data->>buyer2,buyer2_legacy_name:offer_data->>buyer2Name,offer_price,legacy_offer_price:offer_data->>offerPrice,status,signwell_status,created_at,last_updated';
const PROFILE_COLUMNS = OFFER_PROFILE_COLUMNS;
const IABS_COLUMNS = 'original_filename,byte_size,updated_at';
const AGENT_WORKSPACE_API_URL = `${HOME_OFFER_FLOW_ORIGIN}/api/admin-dashboard`;
export const OFFER_PAGE_SIZE = 25;
export const OFFER_HISTORY_SEARCH_LIMIT = 100;
export const OFFER_ACTIVITY_PAGE_SIZE = 10;
const WORKSPACE_READ_TIMEOUT_MS = 20_000;
const COMPLETION_LABEL = 'Buyer Signatures Complete';
const OFFER_STATUS_LABELS = Object.freeze({
  'draft': 'Draft - not sent',
  'draft not sent': 'Draft - not sent',
  'created': 'Draft - not sent',
  'generated': 'Draft - not sent',
  'saved': 'Draft - not sent',
  'sent': 'Awaiting Buyer Signature',
  'shared': 'Awaiting Buyer Signature',
  'sent for signature': 'Awaiting Buyer Signature',
  'awaiting signature': 'Awaiting Buyer Signature',
  'awaiting signatures': 'Awaiting Buyer Signature',
  'awaiting buyer signature': 'Awaiting Buyer Signature',
  'awaiting buyer signatures': 'Awaiting Buyer Signature',
  'viewed': 'Viewed',
  'buyer viewed': 'Viewed',
  'signed': 'Partially Signed',
  'pending': 'Partially Signed',
  'in progress': 'Partially Signed',
  'partial': 'Partially Signed',
  'partially signed': 'Partially Signed',
  'partially buyer signed': 'Partially Signed',
  'buyer signed': 'Partially Signed',
  'complete': COMPLETION_LABEL,
  'completed': COMPLETION_LABEL,
  'fully signed': COMPLETION_LABEL,
  'buyer signatures complete': COMPLETION_LABEL,
  'declined': 'Declined',
  'rejected': 'Closed',
  'expired': 'Expired',
  'canceled': 'Cancelled',
  'cancelled': 'Cancelled',
  'email delivery bounced': 'Bounced',
  'bounced': 'Bounced',
  'error': 'Error'
});

function completionLabelSearch(tokens, groups) {
  const matched = tokens.map(token => COMPLETION_LABEL.toLowerCase().includes(token.toLowerCase()));
  if (!matched.some(Boolean)) return `and(${groups.join(',')})`;
  // Fixed allowlisted patterns only; no user input enters a regular expression.
  // Match the same separator/case/whitespace aliases as displayOfferStatus.
  const aliases = Object.entries(OFFER_STATUS_LABELS)
    .filter(([, label]) => label === COMPLETION_LABEL).map(([raw]) => raw.replaceAll(' ', '[[:space:]_-]+'));
  const pattern = values => JSON.stringify(`^[[:space:]]*(${values.join('|')})[[:space:]]*$`);
  const completed = `or(signwell_status.imatch.${pattern(aliases)},and(or(signwell_status.is.null,signwell_status.eq.""),status.imatch.${pattern([...aliases, 'signed'])}))`;
  const statusGroups = groups.filter((_, i) => matched[i]);
  const otherGroups = groups.filter((_, i) => !matched[i]);
  // Factor shared buyer/property terms outside the alternative: every term
  // must still match this row, and expansion happens once rather than per token.
  return `and(${[...otherGroups, `or(and(${statusGroups.join(',')}),${completed})`].join(',')})`;
}
const ACTIVITY_LABELS = Object.freeze({
  signwell_status_refresh: 'Signing status refreshed',
  resume_retry_succeeded: 'Offer resumed',
  resume_clicked: 'Offer reopened',
  terms_reuse_clicked: 'Started an offer from saved terms'
});
const ACTIVITY_STATUSES = Object.freeze({
  'draft - not sent': 'Draft - not sent',
  draft: 'Draft',
  sent: 'Awaiting Buyer Signature',
  'sent for signature': 'Awaiting Buyer Signature',
  'awaiting buyer signature': 'Awaiting Buyer Signature',
  viewed: 'Viewed',
  'buyer viewed': 'Viewed',
  pending: 'Partially Signed',
  signed: 'Partially Signed',
  'partially signed': 'Partially Signed',
  complete: 'Buyer Signatures Complete',
  completed: 'Buyer Signatures Complete',
  'buyer signatures complete': 'Buyer Signatures Complete',
  declined: 'Declined',
  rejected: 'Declined',
  expired: 'Expired',
  cancelled: 'Cancelled',
  canceled: 'Cancelled',
  'email delivery bounced': 'Bounced',
  bounced: 'Bounced',
  error: 'Error'
});

function withWorkspaceReadDeadline(operation, timeoutMessage, timeoutMs = WORKSPACE_READ_TIMEOUT_MS) {
  const deadlineMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : WORKSPACE_READ_TIMEOUT_MS;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timeoutId;
  const request = Promise.resolve().then(() => operation(controller?.signal));
  const deadline = new Promise((resolve, reject) => {
    timeoutId = setTimeout(() => {
      try { controller?.abort(); } catch { /* the race still bounds the wait */ }
      const error = new Error(timeoutMessage);
      error.code = 'workspace_read_timeout';
      reject(error);
    }, deadlineMs);
  });
  return Promise.race([request, deadline]).finally(() => clearTimeout(timeoutId));
}

function attachReadSignal(query, signal) {
  if (signal && typeof query?.abortSignal === 'function') query.abortSignal(signal);
  return query;
}

function isSafePageOffset(offset, pageSize) {
  return Number.isSafeInteger(offset) && offset >= 0
    && offset <= Number.MAX_SAFE_INTEGER - pageSize;
}

function normalizeOfferRow(row) {
  if (!row || typeof row !== 'object') return row;
  const { buyer2_current_name: currentCoBuyerName, buyer2_legacy_name: legacyCoBuyerName, legacy_offer_price: legacyOfferPrice, ...offer } = row;
  const normalizedOffer = typeof offer.buyer_name === 'string'
    ? { ...offer, buyer_name: offer.buyer_name.trim() }
    : offer;
  const currentPrice = parseOfferMoneyEntry(offer.offer_price);
  const fallbackPrice = parseOfferMoneyEntry(legacyOfferPrice);
  if ((!currentPrice.valid || currentPrice.empty || currentPrice.value <= 0) &&
      fallbackPrice.valid && !fallbackPrice.empty && fallbackPrice.value > 0) {
    normalizedOffer.offer_price = fallbackPrice.value;
  }
  const coBuyerName = [offer.buyer2_name, currentCoBuyerName, legacyCoBuyerName]
    .find(value => typeof value === 'string' && value.trim());
  if (coBuyerName) return { ...normalizedOffer, buyer2_name: coBuyerName.trim().slice(0, 200) };
  if (typeof offer.buyer2_name === 'string') return { ...normalizedOffer, buyer2_name: '' };
  return normalizedOffer;
}

function normalizeOfferRows(rows) {
  return Array.isArray(rows) ? rows.map(normalizeOfferRow) : [];
}

function normalizeHistoricalSearchRows(rows) {
  const invalid = () => new Error('We couldn’t search older offers. Try again.');
  if (!Array.isArray(rows) || rows.length > OFFER_HISTORY_SEARCH_LIMIT + 1
      || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) throw invalid();
  const normalized = normalizeOfferRows(rows), ids = new Set();
  // Check the lookahead row too: partial results must not advance a corrupt page.
  for (const row of normalized) {
    if (typeof row.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(row.id) || ids.has(row.id)) throw invalid();
    ids.add(row.id);
    for (const field of ['property_address','buyer_name','buyer2_name','status','signwell_status','created_at','last_updated']) {
      if (row[field] !== undefined && row[field] !== null && typeof row[field] !== 'string') throw invalid();
    }
  }
  return normalized;
}

export function parseOfferDateSearch(value, now = new Date()) {
  const text = String(value || '');
  const monthNames = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
  const patterns = [
    { expression: /\b(20\d{2})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])\b/, values: match => [Number(match[1]), Number(match[2]), Number(match[3])] },
    { expression: /\b(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(20\d{2})\b/, values: match => [Number(match[3]), Number(match[1]), Number(match[2])] },
    { expression: new RegExp(`\\b(${monthNames})\\s+(0?[1-9]|[12]\\d|3[01])(?:,?\\s+(20\\d{2}))?\\b`, 'i'), values: match => {
      const month = match[1].slice(0, 3).toLowerCase();
      return [Number(match[3] || now.getFullYear()), ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(month) + 1, Number(match[2])];
    } }
  ];
  for (const { expression, values } of patterns) {
    const match = expression.exec(text);
    if (!match) continue;
    const [year, month, day] = values(match);
    const startDate = new Date(year, month - 1, day);
    if (startDate.getFullYear() !== year || startDate.getMonth() !== month - 1 || startDate.getDate() !== day) return null;
    const endDate = new Date(year, month - 1, day + 1);
    return { start: startDate.toISOString(), end: endDate.toISOString(), remainingTerm: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`.trim() };
  }
  return null;
}

async function fetchOfferSummaryPage(client, userId, offset, { signal, deadlineAt, fetchImpl, apiUrl, errorMessage }) {
  const { data, error } = await client.auth.getSession();
  const session = data?.session;
  if (error || !session?.access_token || !session.user?.id) throw sessionExpiredError();
  const accountChangedMessage = 'Your account changed before offers finished loading. Refresh your workspace.';
  if (session.user.id !== userId) throw accountChangedError(accountChangedMessage);
  const url = new URL(apiUrl);
  url.search = new URLSearchParams({
    scope: 'agent_offer_history', offset: String(offset), limit: String(OFFER_PAGE_SIZE), view: 'summary',
  }).toString();
  let response;
  try {
    response = await fetchWithSessionRecovery({
      fetchImpl, url: url.toString(), accessToken: session.access_token, auth: client.auth,
      expectedUserId: userId, signal, deadlineAt, accountChangedMessage,
      request: {method: 'GET', headers: {Accept: 'application/json'}}
    });
  } catch (error) {
    if (['account_changed', 'session_expired', 'session_refresh_timeout'].includes(error?.code)) throw error;
    throw new Error(errorMessage);
  }
  if (response.status === 401) throw sessionExpiredError();
  const page = await response.json().catch(() => null);
  if (!response.ok || page?.offset !== offset || !Array.isArray(page.offers) ||
      page.offers.length > OFFER_PAGE_SIZE || page.nextOffset !== offset + page.offers.length ||
      typeof page.hasMore !== 'boolean' || (page.hasMore && !page.offers.length)) {
    throw new Error(errorMessage);
  }
  return {offers: normalizeOfferRows(page.offers), hasMoreOffers: page.hasMore};
}

async function fetchSubscriptionState(client, userId, { signal, deadlineAt, fetchImpl, apiUrl }) {
  const accountChangedMessage = 'Your account changed before subscription status loaded. Refresh your workspace.';
  try {
    const { data, error } = await client.auth.getSession();
    const session = data?.session;
    if (error || !session?.access_token || !session.user?.id) throw sessionExpiredError();
    if (session.user.id !== userId) throw accountChangedError(accountChangedMessage);
    const response = await fetchWithSessionRecovery({
      fetchImpl, url: apiUrl, accessToken: session.access_token, auth: client.auth,
      expectedUserId: userId, signal, deadlineAt, accountChangedMessage,
      request: { method: 'POST', headers: {Accept: 'application/json', 'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'load_agent_subscription'}) }
    });
    if (response.status === 401) throw sessionExpiredError();
    const payload = await response.json().catch(() => null);
    const subscription = payload?.subscription;
    if (!response.ok || payload?.ok !== true || !Object.prototype.hasOwnProperty.call(payload, 'subscription') ||
        (subscription !== null && (typeof subscription !== 'object' || Array.isArray(subscription) ||
          !['plan', 'status'].every(key => Object.prototype.hasOwnProperty.call(subscription, key) &&
            (subscription[key] === null || typeof subscription[key] === 'string'))))) {
      throw new Error('Subscription status is unavailable.');
    }
    const current = await client.auth.getSession();
    if (current?.error || !current?.data?.session?.user?.id) throw sessionExpiredError();
    if (current.data.session.user.id !== userId) throw accountChangedError(accountChangedMessage);
    const safe = subscription === null ? null : {plan: subscription.plan, status: subscription.status};
    if (safe) {
      // Display-only allowlist: never retain Stripe IDs, payment data or arbitrary API fields.
      for (const field of ['trial_ends_at', 'current_period_end', 'cancel_at']) {
        if (typeof subscription[field] === 'string' && subscription[field].length <= 40) safe[field] = subscription[field];
      }
      if (typeof subscription.cancel_at_period_end === 'boolean') safe.cancel_at_period_end = subscription.cancel_at_period_end;
    }
    return {data: safe, error: null};
  } catch (error) {
    if (['account_changed', 'session_expired', 'session_refresh_timeout'].includes(error?.code)) throw error;
    return {data: null, error: {code: 'subscription_unavailable'}};
  }
}

export async function loadAgentWorkspace(client, userId, { timeoutMs = WORKSPACE_READ_TIMEOUT_MS, includeOffers = true, fetchImpl = fetch, apiUrl = AGENT_WORKSPACE_API_URL } = {}) {
  if (!client || !userId) throw new Error('An authenticated account is required.');

  const requestTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : WORKSPACE_READ_TIMEOUT_MS;
  const deadlineAt = Date.now() + requestTimeoutMs;
  const errorMessage = 'We couldn’t load your agent workspace. Refresh to try again.';
  return withWorkspaceReadDeadline(async signal => {
    let { data: account, error: accountError } = await attachReadSignal(client.from('hof_profiles')
      .select('id,email,role').eq('id', userId), signal).maybeSingle();
    if (accountError) {
      throw new Error('We couldn’t load your agent workspace. Refresh to try again.');
    }
    const newAccount=!account;
    if (!account) {
      account=await bootstrapNativeAgentAccount(client,userId,{signal});
    }
    if (String(account.id) !== String(userId)) {
      throw new Error('We couldn’t verify your agent workspace. Sign out and sign in again.');
    }
    if (!['agent', 'brokerage_admin'].includes(account.role)) {
      throw new Error('This workspace is available to agent accounts. Sign in with your agent account.');
    }

    const loadProfile = async () => {
      const { data: alias, error: aliasError } = await attachReadSignal(client.from('hof_agent_profile_aliases')
        .select('canonical_user_id').eq('login_user_id', userId), signal).maybeSingle();
      if (aliasError) return { data: null, error: aliasError };
      return attachReadSignal(client.from('hof_agent_profiles').select(PROFILE_COLUMNS)
        .eq('user_id', alias?.canonical_user_id || userId), signal).maybeSingle();
    };
    const [
      { data: profile, error: profileError },
      offerPage,
      { data: iabsDocument, error: iabsError },
      { data: subscription, error: subscriptionError }
    ] = await Promise.all([
      loadProfile(),
      includeOffers ? fetchOfferSummaryPage(client, userId, 0, {signal, deadlineAt, fetchImpl, apiUrl, errorMessage}) : null,
      attachReadSignal(client.from('hof_agent_documents').select(IABS_COLUMNS).eq('user_id', userId)
        .eq('document_type', 'iabs'), signal).maybeSingle(),
      fetchSubscriptionState(client, userId, {signal, deadlineAt, fetchImpl, apiUrl})
    ]);
    if (profileError) {
      throw new Error('We couldn’t load your agent workspace. Refresh to try again.');
    }

    const workspace = {
      account: { userId, email: account.email || '', role: account.role, ...(newAccount?{newAccount:true}:{}) },
      profile: profile || {},
      iabsDocument: iabsError ? null : iabsDocument || null,
      iabsLoadError: !!iabsError,
      subscription: subscriptionError ? null : subscription || null,
      subscriptionLoadError: !!subscriptionError
    };
    return offerPage ? {...workspace, ...offerPage} : workspace;
  }, 'Your agent workspace took too long to load. Check your connection and refresh to try again.', timeoutMs);
}

export async function loadMoreAgentOffers(client, userId, offset, { timeoutMs = WORKSPACE_READ_TIMEOUT_MS, fetchImpl = fetch, apiUrl = AGENT_WORKSPACE_API_URL } = {}) {
  if (!client || !userId) throw new Error('An authenticated account is required.');
  if (!isSafePageOffset(offset, OFFER_PAGE_SIZE) || offset > 100000) throw new TypeError('A valid recent-offer offset is required.');
  const requestTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : WORKSPACE_READ_TIMEOUT_MS;
  const deadlineAt = Date.now() + requestTimeoutMs;
  const errorMessage = 'We couldn’t load older offers. Try again.';
  return withWorkspaceReadDeadline(signal =>
    fetchOfferSummaryPage(client, userId, offset, {signal, deadlineAt, fetchImpl, apiUrl, errorMessage}),
  'Loading older offers took too long. Check your connection and try again.', timeoutMs);
}

export async function searchAgentOffers(client, userId, searchTerm, { offset = 0, timeoutMs = WORKSPACE_READ_TIMEOUT_MS } = {}) {
  if (!client || !userId) throw new Error('An authenticated account is required.');
  const pageOffset = Number(offset);
  if (!isSafePageOffset(pageOffset, OFFER_HISTORY_SEARCH_LIMIT)) throw new TypeError('A valid older-offer search offset is required.');
  const boundedSearchTerm = String(searchTerm || '').slice(0, 160);
  const dateSearch = parseOfferDateSearch(boundedSearchTerm);
  const tokenTerm = dateSearch ? dateSearch.remainingTerm : boundedSearchTerm;
  const tokens = tokenTerm.normalize('NFKC').match(/[\p{L}\p{N}]+/gu) || [];
  const boundedTokens = tokens.join(' ').slice(0, 160).trim().split(/\s+/).filter(Boolean);
  if (!boundedTokens.length && !dateSearch) throw new TypeError('Enter a search term for older offers.');

  return withWorkspaceReadDeadline(async signal => {
    const searchableFields = [
      'buyer_name', 'property_address', 'buyer2_name', 'offer_data->>buyer2',
      'offer_data->>buyer2Name', 'offer_data->>offerPrice', 'status', 'signwell_status'
    ];
    const tokenGroups = boundedTokens.map(token => {
      const pattern = `*${token}*`;
      const alternatives = searchableFields.map(field => `${field}.ilike.${pattern}`);
      if (/^(?:email|delivery|bounce|bounced)$/i.test(token)) {
        alternatives.push('signwell_status.in.("Email Delivery Bounced","Bounced")');
      }
      return `or(${alternatives.join(',')})`;
    });
    const filters = tokenGroups.length ? [completionLabelSearch(boundedTokens, tokenGroups)] : [];
    const dateFilter = dateSearch
      ? `and(last_updated.gte.${JSON.stringify(dateSearch.start)},last_updated.lt.${JSON.stringify(dateSearch.end)}),and(last_updated.is.null,created_at.gte.${JSON.stringify(dateSearch.start)},created_at.lt.${JSON.stringify(dateSearch.end)})`
      : '';
    const baseFilter = filters.join(',');
    let searchFilter = dateFilter ? baseFilter ? `and(or(${baseFilter}),or(${dateFilter}))` : dateFilter : baseFilter;
    // Prices can live only in the numeric column, without a legacy answer.
    // Keep text matches (including addresses) and add an exact numeric match
    // only when the entire query is a valid, positive displayed amount.
    const priceSearch = parseOfferMoneyEntry(boundedSearchTerm.normalize('NFKC'));
    if (priceSearch.valid && !priceSearch.empty && priceSearch.value > 0) {
      searchFilter = `${searchFilter},offer_price.eq.${priceSearch.value}`;
    }
    let query = client.from('hof_offers').select(OFFER_COLUMNS).eq('user_id', userId).is('deleted_at', null);
    if (searchFilter) query = query.or(searchFilter);
    const { data, error } = await attachReadSignal(query
      .order('last_updated', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false })
      .range(pageOffset, pageOffset + OFFER_HISTORY_SEARCH_LIMIT), signal);
    if (error) throw new Error('We couldn’t search older offers. Try again.');
    const rows = normalizeHistoricalSearchRows(data);
    return {
      offers: rows.slice(0, OFFER_HISTORY_SEARCH_LIMIT),
      hasMoreMatches: rows.length > OFFER_HISTORY_SEARCH_LIMIT,
      nextOffset: pageOffset + Math.min(rows.length, OFFER_HISTORY_SEARCH_LIMIT)
    };
  }, 'Searching older offers took too long. Check your connection and try again.', timeoutMs);
}

export function appendOfferPageForAccount(current, page, userId) {
  if (!current?.account?.userId || current.account.userId !== userId) return current;
  const offers = Array.isArray(current.offers) ? current.offers : [];
  const seen = new Set(offers.map((offer) => String(offer?.id || '')));
  const additions = [];
  for (const offer of (Array.isArray(page?.offers) ? page.offers : [])) {
    const id = String(offer?.id || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    additions.push(offer);
  }
  return {
    ...current,
    offers: [...offers, ...additions],
    hasMoreOffers: Boolean(page?.hasMoreOffers)
  };
}

export function retainWorkspaceSnapshotsOnPartialFailure(previous, next, userId) {
  if (!previous?.account?.userId || previous.account.userId !== userId || next?.account?.userId !== userId) {
    return next;
  }
  return {
    ...next,
    offers: next.offers === undefined ? previous.offers : next.offers,
    hasMoreOffers: next.hasMoreOffers === undefined ? previous.hasMoreOffers : next.hasMoreOffers,
    iabsDocument: next.iabsLoadError && previous.iabsDocument ? previous.iabsDocument : next.iabsDocument,
    subscription: next.subscriptionLoadError && previous.subscription ? previous.subscription : next.subscription
  };
}

export function displaySubscriptionPlan(plan) {
  return ({
    agent_starter: 'Agent Starter',
    agent_starter_monthly: 'Agent Starter',
    agent_starter_annual: 'Agent Starter',
    investor_starter: 'Investor Starter',
    agent_pro: 'Agent Pro',
    investor_pro: 'Investor Pro'
  })[String(plan || '').trim().toLowerCase()] || 'Current plan';
}

export function displaySubscriptionAccess(status) {
  return ({
    beta: 'Beta access',
    trialing: 'Free trial active',
    active: 'Active',
    past_due: 'Payment needs attention',
    canceled: 'Canceled',
    free_admin: 'Complimentary access'
  })[String(status || '').trim().toLowerCase()] || 'Access status unavailable';
}

export function shouldDisplaySubscriptionPlan(status) {
  return String(status || '').trim().toLowerCase() !== 'beta';
}

export async function loadOfferActivityPage(client, userId, offerId, { offset = 0, timeoutMs = WORKSPACE_READ_TIMEOUT_MS, fetchImpl = fetch, apiUrl = AGENT_WORKSPACE_API_URL } = {}) {
  if (!client || !userId || !offerId) throw new Error('An authenticated account is required.');
  if (!isSafePageOffset(offset, OFFER_ACTIVITY_PAGE_SIZE) || offset > 10000) throw new Error('Choose a valid activity page.');
  if (typeof fetchImpl !== 'function') throw new Error('We couldn’t load this offer’s activity. Try again.');
  const requestTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : WORKSPACE_READ_TIMEOUT_MS;
  const deadlineAt = Date.now() + requestTimeoutMs;
  const url = new URL(apiUrl);
  url.search = new URLSearchParams({
    scope: 'agent_offer_activity_timeline', offer_id: offerId,
    offset: String(offset), page_size: String(OFFER_ACTIVITY_PAGE_SIZE),
  }).toString();
  return withWorkspaceReadDeadline(async signal => {
    const { data: sessionData, error: sessionError } = await client.auth?.getSession?.() || {};
    const session = sessionData?.session;
    const accessToken = session?.access_token;
    if (sessionError || !accessToken) throw sessionExpiredError();
    if (!session.user?.id) throw sessionExpiredError();
    if (session.user.id !== userId) throw accountChangedError('Your account changed before the offer activity loaded. Refresh your workspace.');
    let response;
    try {
      response = await fetchWithSessionRecovery({
        fetchImpl,
        url: url.toString(),
        accessToken,
        auth: client.auth,
        expectedUserId: userId,
        signal,
        deadlineAt,
        accountChangedMessage: 'Your account changed before the offer activity loaded. Refresh your workspace.',
        request: { method: 'GET', headers: { Accept: 'application/json' } }
      });
    } catch (error) {
      if (['session_expired', 'account_changed', 'session_refresh_timeout'].includes(error?.code)) throw error;
      throw new Error('We couldn’t load this offer’s activity. Try again.');
    }
    if (response.status === 401) throw sessionExpiredError();
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result?.offerId !== offerId || !Array.isArray(result.events) ||
        result.events.length > OFFER_ACTIVITY_PAGE_SIZE || result.nextOffset !== offset + result.events.length ||
        typeof result.hasMore !== 'boolean' || (result.hasMore && result.nextOffset === offset)) {
      throw new Error('We couldn’t load this offer’s activity. Try again.');
    }
    const rows = result.events;
    const events = rows.map((event) => ({
      id: String(event.id || ''),
      label: ACTIVITY_LABELS[String(event.event_type || '').trim().toLowerCase()] || 'Offer activity',
      status: ACTIVITY_STATUSES[String(event.status || '').trim().toLowerCase()] || '',
      date: displayOfferDate(event.created_at),
      createdAt: String(event.created_at || '')
    }));
    return { events, hasMore: result.hasMore, nextOffset: result.nextOffset };
  }, 'Loading this offer’s activity took too long. Check your connection and try again.', requestTimeoutMs);
}

export function mergeOfferActivityEvents(current, incoming) {
  const byId = new Map();
  for (const event of [...(Array.isArray(current) ? current : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    if (event && typeof event.id === 'string' && event.id) byId.set(event.id, event);
  }
  return [...byId.values()].sort((left, right) => {
    const leftTime = Date.parse(left.createdAt || '');
    const rightTime = Date.parse(right.createdAt || '');
    if (Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime !== rightTime) return rightTime - leftTime;
    if (Number.isFinite(leftTime) !== Number.isFinite(rightTime)) return Number.isFinite(leftTime) ? -1 : 1;
    return right.id.localeCompare(left.id);
  });
}

export async function loadOfferActivity(client, userId, offerId, options) {
  const page = await loadOfferActivityPage(client, userId, offerId, options);
  return page.events;
}

export function displayOfferStatus(offer) {
  const value = String(offer?.signwell_status || offer?.status || '').trim();
  if (!value) return 'Draft - not sent';
  const normalized = value.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!offer?.signwell_status && normalized === 'signed') return 'Buyer Signatures Complete';
  return OFFER_STATUS_LABELS[normalized] || 'In progress';
}

export function hasActiveDeliveryBounce(offer) {
  const status = displayOfferStatus(offer).trim().toLowerCase();
  if (offer?.email_delivery_bounced !== true && status !== 'bounced') return false;
  return !['draft - not sent', 'buyer signatures complete', 'declined', 'expired', 'cancelled', 'closed'].includes(status);
}

export function primaryOfferActionLabel(offer) {
  return displayOfferStatus(offer) === 'Draft - not sent' ? 'Continue draft' : 'Open offer';
}

export function offerStatusTone(status) {
  const value = String(status || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (['buyer signatures complete', 'complete', 'completed', 'fully signed'].includes(value)) return 'success';
  if (['declined', 'rejected', 'expired', 'cancelled', 'canceled', 'closed', 'bounced', 'error'].includes(value)) return 'issue';
  if (['sent', 'sent for signature', 'awaiting signature', 'awaiting buyer signature', 'viewed', 'buyer viewed', 'signed', 'buyer signed', 'partially signed', 'partially buyer signed'].includes(value)) return 'pending';
  return 'neutral';
}

export function displayOfferAddress(offer) {
  return String(offer?.property_address || '').trim() || 'Address not added';
}

export function displayOfferPrice(value) {
  const parsed = parseOfferMoneyEntry(value);
  if (!parsed.valid || parsed.empty || parsed.value <= 0) return 'Price not set';
  const hasCents = Math.round(parsed.value * 100) % 100 !== 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0
  }).format(parsed.value);
}

export function displayOfferDate(value) {
  if (!value) return 'Recently saved';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently saved';
  const options = { month: 'short', day: 'numeric' };
  if (date.getFullYear() !== new Date().getFullYear()) options.year = 'numeric';
  return date.toLocaleDateString(undefined, options);
}
