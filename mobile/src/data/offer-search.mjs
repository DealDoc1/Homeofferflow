import { displayOfferAddress, displayOfferPrice, displayOfferStatus, hasActiveDeliveryBounce, offerStatusTone } from './agent-workspace.mjs';
import { parseOfferMoneyEntry } from '../shared/offer-money.cjs';

export const OFFER_STATUS_FILTERS = [
  { value: 'all', label: 'All offers' },
  { value: 'draft', label: 'Drafts' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'complete', label: 'Complete' },
  { value: 'attention', label: 'Needs attention' }
];

function matchesStatusFilter(offer, statusFilter) {
  if (!statusFilter || statusFilter === 'all') return true;
  const status = displayOfferStatus(offer);
  const tone = offerStatusTone(status);
  if (statusFilter === 'draft') return status === 'Draft - not sent';
  if (statusFilter === 'complete') return tone === 'success';
  if (statusFilter === 'attention') return hasActiveDeliveryBounce(offer) || tone === 'issue';
  if (statusFilter === 'in_progress') return !hasActiveDeliveryBounce(offer) && status !== 'Draft - not sent' && tone !== 'success' && tone !== 'issue';
  return true;
}

function searchTokens(value) {
  return String(value || '').normalize('NFKD').replace(/\p{M}+/gu, '').match(/[\p{L}\p{N}]+/gu) || [];
}

export function hasOfferSearchTokens(value) {
  return searchTokens(value).length > 0;
}

function matchesAllTokens(value, tokens) {
  const normalized = String(value || '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase();
  return tokens.every(token => normalized.includes(token.toLowerCase()));
}

export function filterRecentOffers(offers, query, statusFilter = 'all') {
  const rows = Array.isArray(offers) ? offers : [];
  const rawQuery = String(query || '').trim();
  const tokens = searchTokens(rawQuery);
  if (rawQuery && !tokens.length) return [];
  if (!tokens.length && (!statusFilter || statusFilter === 'all')) return rows;
  return rows.filter((offer) => {
    if (!matchesStatusFilter(offer, statusFilter)) return false;
    if (!tokens.length) return true;
    const parsedPrice = parseOfferMoneyEntry(offer?.offer_price);
    const priceSearchText = parsedPrice.valid && !parsedPrice.empty && parsedPrice.value > 0
      ? `${displayOfferPrice(parsedPrice.value)} ${parsedPrice.value.toFixed(2).replace('.', '')}`
      : '';
    const dateValue = offer?.last_updated || offer?.created_at;
    const date = dateValue ? new Date(dateValue) : null;
    const searchableDate = date && !Number.isNaN(date.getTime())
      ? `${new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(date)} ${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      : '';
    const deliverySearchText = hasActiveDeliveryBounce(offer) ? 'email delivery bounced' : '';
    const searchableText = [offer?.buyer_name, offer?.buyer2_name, displayOfferAddress(offer), displayOfferStatus(offer), priceSearchText, searchableDate, deliverySearchText]
      .filter(Boolean).join(' ');
    return matchesAllTokens(searchableText, tokens);
  });
}

export function describeOfferSearchResults(query, matchingCount, loadedCount, hasMoreOffers, statusFilter = 'all') {
  const rawQuery = String(query || '').trim();
  const hasQuery = hasOfferSearchTokens(rawQuery);
  const filter = OFFER_STATUS_FILTERS.find((item) => item.value === statusFilter);
  if (!rawQuery && (!filter || filter.value === 'all')) return '';
  const matches = rawQuery && !hasQuery ? 0 : Math.max(0, Number(matchingCount) || 0);
  const loaded = Math.max(0, Number(loadedCount) || 0);
  const matchLabel = rawQuery
    ? `${matches} match${matches === 1 ? '' : 'es'}${filter && filter.value !== 'all' ? ` in ${filter.label}` : ''}`
    : `${matches} offer${matches === 1 ? '' : 's'} in ${filter.label}`;
  const offerLabel = `${loaded} loaded offer${loaded === 1 ? '' : 's'}`;
  const olderOffersHint = hasMoreOffers && (!rawQuery || hasQuery)
    ? hasQuery ? ' Load older offers to search the rest.' : ' Load older offers to see the rest.'
    : '';
  return `${matchLabel} among ${offerLabel}.${olderOffersHint}`;
}

export function mergeOfferSearchMatches(loadedOffers, searchedOffers) {
  const offers = Array.isArray(loadedOffers) ? loadedOffers : [];
  const seen = new Set(offers.map(offer => String(offer?.id || '')).filter(Boolean));
  const merged = [...offers];
  for (const offer of (Array.isArray(searchedOffers) ? searchedOffers : [])) {
    const id = String(offer?.id || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    merged.push(offer);
  }
  return merged;
}

export function updateOfferSearchMatch(search, offerId, statusResult) {
  if (!search || !Array.isArray(search.offers) || !statusResult || typeof statusResult !== 'object') return search;
  return {
    ...search,
    offers: search.offers.map(offer => String(offer?.id) === String(offerId)
      ? { ...offer, signwell_status: statusResult.status,
          email_delivery_bounced: offer.email_delivery_bounced === true || statusResult.emailDeliveryBounced === true }
      : offer)
  };
}

export function describeCompleteOfferSearchResults(matchingCount, hasMoreMatches = false, statusFilter = 'all') {
  const count = Math.max(0, Number(matchingCount) || 0);
  if (hasMoreMatches) {
    const filter = OFFER_STATUS_FILTERS.find(item => item.value === statusFilter);
    const scope = filter && filter.value !== 'all' ? ` in ${filter.label}` : ' across your saved offers';
    return `Showing ${count} matches${scope}. Load more matches to continue.`;
  }
  return `${count} match${count === 1 ? '' : 'es'} across your saved offers.`;
}

export function describeOfferSearchEmptyTitle(completedSearch) {
  if (!completedSearch) return 'No matches in the offers shown';
  if (completedSearch.hasMoreMatches) return 'More matches may be available';
  return 'No saved offers match';
}
