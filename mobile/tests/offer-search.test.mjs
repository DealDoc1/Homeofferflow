import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { describeCompleteOfferSearchResults, describeOfferSearchEmptyTitle, describeOfferSearchResults, filterRecentOffers, hasOfferSearchTokens, mergeOfferSearchMatches, OFFER_STATUS_FILTERS, updateOfferSearchMatch } from '../src/data/offer-search.mjs';
import { resetOfferFiltersAndReturnFocus } from '../src/data/offer-filter-reset.mjs';

const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const offers = [
  { id: '1', buyer_name: 'Jordan Lee', property_address: '1200 Oak Street, Dallas, TX', status: 'draft', signwell_status: 'draft' },
  { id: '2', buyer_name: 'Amira Patel', property_address: '44 Lake View, Plano, TX', status: 'sent', signwell_status: 'awaiting_signature' },
  { id: '3', buyer_name: 'Taylor Johnson', property_address: '8 Elm Road, Allen, TX', status: 'completed', signwell_status: 'completed' }
];

test('filters recent offers by case-insensitive property address', () => {
  assert.deepEqual(filterRecentOffers(offers, '  OAK '), [offers[0]]);
});

test('treats punctuation as token separators like older-offer search', () => {
  assert.deepEqual(filterRecentOffers(offers, 'Oak, Dallas #TX'), [offers[0]]);
  assert.deepEqual(filterRecentOffers(offers, 'Dallas Oak'), [offers[0]]);
  assert.deepEqual(filterRecentOffers(offers, '... #'), []);
});

test('normalizes compatibility-width characters in recent-offer search', () => {
  const offer = { id: 'wide', buyer_name: 'Ｓａｍ Lee', property_address: '12 Main Street' };
  assert.deepEqual(filterRecentOffers([offer], 'Sam,'), [offer]);
  assert.equal(hasOfferSearchTokens('Sam,'), true);
  assert.equal(hasOfferSearchTokens('... #'), false);
});

test('matches visible recent-offer names and places with or without diacritics', () => {
  const offer = { id: 'accented', buyer_name: 'José Núñez', property_address: '8 Málaga Way' };
  assert.deepEqual(filterRecentOffers([offer], 'Jose Nunez'), [offer]);
  assert.deepEqual(filterRecentOffers([offer], 'Málaga Jose'), [offer]);
  assert.deepEqual(filterRecentOffers([offer], 'Núñez Malaga'), [offer]);
});

test('filters by familiar offer status labels', () => {
  assert.deepEqual(filterRecentOffers(offers, 'awaiting buyer'), [offers[1]]);
  assert.deepEqual(filterRecentOffers(offers, 'signatures complete'), [offers[2]]);
});

test('filters by buyer name locally and combines buyer matches with status filters', () => {
  assert.deepEqual(filterRecentOffers(offers, '  JORDAN '), [offers[0]]);
  assert.deepEqual(filterRecentOffers(offers, 'amira', 'in_progress'), [offers[1]]);
  assert.deepEqual(filterRecentOffers(offers, 'amira', 'complete'), []);
});

test('matches search terms in any order across visible buyer and property fields', () => {
  assert.deepEqual(filterRecentOffers(offers, 'Jordan Dallas'), [offers[0]]);
  assert.deepEqual(filterRecentOffers(offers, 'Dallas Jordan'), [offers[0]]);
  assert.deepEqual(filterRecentOffers(offers, 'Amira Plano'), [offers[1]]);
  assert.deepEqual(filterRecentOffers(offers, 'Taylor Allen'), [offers[2]]);
});

test('searches visible offer price in grouped and ungrouped forms', () => {
  const priced = { ...offers[0], offer_price: 300000 };
  const cents = { ...offers[1], offer_price: 425000.5 };
  assert.deepEqual(filterRecentOffers([priced], '300,000'), [priced]);
  assert.deepEqual(filterRecentOffers([priced], '300000'), [priced]);
  assert.deepEqual(filterRecentOffers([cents], '$425,000.50'), [cents]);
  assert.deepEqual(filterRecentOffers([cents], '42500050'), [cents]);
  assert.deepEqual(filterRecentOffers([{ ...offers[2], offer_price: 0 }], 'Price not set'), []);
  assert.deepEqual(filterRecentOffers([{ ...offers[2], offer_price: 'unknown' }], 'unknown'), []);
});

test('searches recent offers by the date shown on the card', () => {
  const dated = { ...offers[0], last_updated: new Date(2026, 9, 26, 12).toISOString() };
  assert.deepEqual(filterRecentOffers([dated], 'October 26, 2026'), [dated]);
  assert.deepEqual(filterRecentOffers([dated], '2026-10-26'), [dated]);
  assert.deepEqual(filterRecentOffers([dated], 'October 25, 2026'), []);
});

test('names the searchable offer date as the saved date', () => {
  assert.match(app, /accessibilityLabel="Search saved offers by buyer or co-buyer, property, price, status, or saved date"/);
  assert.match(app, /placeholder="Search buyer, property, price, status, or saved date"/);
  assert.match(app, /Search by the saved date shown on an offer, such as October 26, 2026\./);
});

test('filters by the co-buyer name returned in the narrow workspace projection', () => {
  const coBuyerOffer = { ...offers[0], buyer2_name: 'Taylor Co-Buyer', buyer2_email: 'private@example.test' };
  assert.deepEqual(filterRecentOffers([coBuyerOffer], 'taylor co-buyer'), [coBuyerOffer]);
  assert.deepEqual(filterRecentOffers([coBuyerOffer], 'PRIVATE@example.test'), []);
});

test('status filters group drafts, in-progress offers, completed offers, and issues', () => {
  const issue = { id: '4', property_address: '9 Pine Avenue', status: 'bounced' };
  const unknown = { id: '5', property_address: '77 Cedar Street', status: 'new_future_state' };
  const rows = [...offers, issue, unknown];
  assert.deepEqual(filterRecentOffers(rows, '', 'draft'), [offers[0]]);
  assert.deepEqual(filterRecentOffers(rows, '', 'in_progress'), [offers[1], unknown]);
  assert.deepEqual(filterRecentOffers(rows, '', 'complete'), [offers[2]]);
  assert.deepEqual(filterRecentOffers(rows, '', 'attention'), [issue]);
  assert.deepEqual(filterRecentOffers(rows, 'oak', 'draft'), [offers[0]]);
  assert.deepEqual(filterRecentOffers(rows, 'oak', 'complete'), []);
  assert.equal(OFFER_STATUS_FILTERS.length, 5);
});

test('delivery bounces appear in attention filters and search', () => {
  const bounced = { id:'6', property_address:'20 Maple Avenue', status:'sent', signwell_status:'Viewed', email_delivery_bounced:true };
  const active = { id:'7', property_address:'21 Maple Avenue', status:'sent', signwell_status:'Viewed', email_delivery_bounced:false };
  assert.deepEqual(filterRecentOffers([bounced], '', 'attention'), [bounced]);
  assert.deepEqual(filterRecentOffers([bounced], 'email delivery bounced'), [bounced]);
  assert.deepEqual(filterRecentOffers([bounced, active], 'email bounced'), [bounced]);
  assert.deepEqual(filterRecentOffers([bounced, active], 'bounced email'), [bounced]);
  assert.deepEqual(filterRecentOffers([bounced], '', 'in_progress'), []);
});

test('requires every buyer, property and delivery term to match the same offer', () => {
  const jordan = { id: 'jordan', buyer_name: 'Jordan Lee', property_address: '20 Maple Avenue', status: 'sent', signwell_status: 'Viewed', email_delivery_bounced: true };
  const other = { ...jordan, id: 'other', buyer_name: 'Alex Smith', property_address: '30 Pine Lane' };
  for (const query of ['Jordan bounced', 'bounced Jordan', 'Maple email delivery', 'Jordan bounce']) {
    assert.deepEqual(filterRecentOffers([jordan, other], query), [jordan]);
    assert.deepEqual(filterRecentOffers([jordan, other], query, 'attention'), [jordan]);
  }
  assert.deepEqual(filterRecentOffers([jordan, other], 'missingbuyer bounced'), []);
  assert.deepEqual(filterRecentOffers([jordan, other], 'Jordan Pine bounced'), []);
});

test('returns the loaded offers for an empty query and no results for an unknown term', () => {
  assert.equal(filterRecentOffers(offers, ''), offers);
  assert.deepEqual(filterRecentOffers(offers, 'not a property'), []);
  assert.deepEqual(filterRecentOffers(null, 'Oak'), []);
});

test('searches visible buyer names but excludes buyer email and private packet fields', () => {
  const privateOffer = { ...offers[0], buyer_email: 'private@example.com', packet_json: { note: 'secret packet text' } };
  assert.deepEqual(filterRecentOffers([privateOffer], 'Jordan'), [privateOffer]);
  assert.deepEqual(filterRecentOffers([privateOffer], 'private@example.com'), []);
  assert.deepEqual(filterRecentOffers([privateOffer], 'secret packet text'), []);
});

test('explains that search covers only loaded offers when an older page remains', () => {
  assert.equal(describeOfferSearchResults('Oak', 1, 25, true), '1 match among 25 loaded offers. Load older offers to search the rest.');
  assert.equal(describeOfferSearchResults('unknown', 0, 1, false), '0 matches among 1 loaded offer.');
  assert.equal(describeOfferSearchResults('... #', 0, 25, true), '0 matches among 25 loaded offers.');
  assert.equal(describeOfferSearchResults('  ', 3, 25, true), '');
  assert.equal(describeOfferSearchResults('', 4, 25, true, 'draft'), '4 offers in Drafts among 25 loaded offers. Load older offers to see the rest.');
  assert.equal(describeOfferSearchResults('Oak', 1, 25, true, 'draft'), '1 match in Drafts among 25 loaded offers. Load older offers to search the rest.');
});

test('merges older search matches without duplicating loaded offers', () => {
  const older = { ...offers[0] };
  assert.deepEqual(mergeOfferSearchMatches(offers.slice(0, 1), [older, offers[1], { buyer_name: 'missing id' }]), [offers[0], offers[1]]);
  assert.equal(describeCompleteOfferSearchResults(2), '2 matches across your saved offers.');
  assert.equal(describeCompleteOfferSearchResults(100, true), 'Showing 100 matches across your saved offers. Load more matches to continue.');
  assert.equal(describeCompleteOfferSearchResults(3, true, 'complete'), 'Showing 3 matches in Complete. Load more matches to continue.');
});

test('keeps the empty search heading non-final while another result page is available', () => {
  assert.equal(describeOfferSearchEmptyTitle({ query: 'Oak', hasMoreMatches: true }), 'More matches may be available');
  assert.equal(describeOfferSearchEmptyTitle({ query: 'Oak', hasMoreMatches: false }), 'No saved offers match');
  assert.equal(describeOfferSearchEmptyTitle(null), 'No matches in the offers shown');
});

test('offers can load more owner-scoped historical search matches and retry a failed page', () => {
  assert.match(app, /const loadMoreOlderOfferMatches = async \(\) => \{/);
  assert.match(app, /onSearchOlderOffers\(query, offset\)/);
  assert.match(app, /offers: mergeOfferSearchMatches\(current\.offers, result\.offers\)/);
  assert.match(app, /hasMoreMatches: result\.hasMoreMatches,[\s\S]*nextOffset: result\.nextOffset/);
  assert.match(app, /function LoadMoreOfferSearchMatchesControl\(\{ loading, error, onPress \}\)/);
  assert.match(app, /accessibilityLabel=\{loading \? 'Loading more offer search matches' : error \? 'Retry loading more offer search matches' : 'Load more offer search matches'\}/);
  assert.match(app, /searchAgentOffers\(supabase, userId, query, \{ offset \}\)/);
  assert.match(app, /visibleOffers\.length === 0 && completedOlderSearch\?\.hasMoreMatches && <LoadMoreOfferSearchMatchesControl/);
  assert.match(app, /ListFooterComponent=\{visibleOffers\.length > 0 && !loading[\s\S]*completedOlderSearch\?\.hasMoreMatches[\s\S]*<LoadMoreOfferSearchMatchesControl/);
  assert.match(app, /: !completedOlderSearch && \(workspace\.hasMoreOffers \|\| moreOffersError \|\| loadingMoreOffers\)/);
  assert.match(app, /olderOfferSearchLoading && !completedOlderSearch && <View accessibilityLiveRegion/);
  assert.match(app, /!!olderOfferSearchError && !completedOlderSearch && <Text accessibilityLiveRegion/);
});

test('native older-offer searches guard rapid duplicate taps but unlock on query change', () => {
  assert.match(app, /const olderOfferSearchBusyRef = useRef\(false\)/);
  assert.match(app, /!workspace\.hasMoreOffers \|\| olderOfferSearchBusyRef\.current/);
  assert.match(app, /!completedOlderSearch\?\.hasMoreMatches \|\| olderOfferSearchBusyRef\.current/);
  assert.match(app, /olderOfferSearchBusyRef\.current = true;[\s\S]*?finally \{\s*if \(requestId === olderOfferSearchRequestRef\.current\) \{\s*olderOfferSearchBusyRef\.current = false;/);
  assert.match(app, /olderOfferSearchRequestRef\.current \+= 1;\s*olderOfferSearchBusyRef\.current = false;\s*setOlderOfferSearch\(null\);\s*setOlderOfferSearchLoading\(false\);\s*setOlderOfferSearchError\(''\);\s*setOfferSearch\(value\)/);
});

test('keeps a search-only offer in sync after signing status refresh', () => {
  const search = { query: 'Oak', hasMoreMatches: false, offers: [{ id: 'old-1', signwell_status: 'Viewed', email_delivery_bounced: false }] };
  assert.deepEqual(updateOfferSearchMatch(search, 'old-1', { status: 'Partially Signed', emailDeliveryBounced: true }), {
    ...search,
    offers: [{ id: 'old-1', signwell_status: 'Partially Signed', email_delivery_bounced: true }]
  });
  assert.deepEqual(updateOfferSearchMatch(search, 'missing', { status: 'Viewed' }), search);
});

test('announces settled search results to screen readers without announcing each keystroke', () => {
  assert.match(app, /AccessibilityInfo\.announceForAccessibility\(searchResultsSummary\)/);
  assert.match(app, /setTimeout\(\(\) => AccessibilityInfo\.announceForAccessibility\(searchResultsSummary\), 500\)/);
  assert.match(app, /return \(\) => clearTimeout\(timer\)/);
  assert.match(app, /if \(!searchResultsSummary\) return undefined/);
});

test('clears buyer/property search and status filters when the signed-in account changes', () => {
  const start = app.indexOf('const changed = requestGateRef.current.setUser(nextSession?.user?.id);');
  const end = app.indexOf('setSession(nextSession);', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const accountChange = app.slice(start, end);
  assert.match(accountChange, /if \(changed\) \{[\s\S]*setWorkspace\(\{ account: \{\}, profile: \{\}, offers: \[\] \}\);/);
  assert.doesNotMatch(accountChange, /setOfferSearch|setOfferStatusFilter/);
  assert.match(app, /<WorkspaceScreen key=\{session\.user\.id\}/);
  assert.match(app, /const \[offerSearch, setOfferSearch\] = useState\(''\)/);
  assert.match(app, /const \[offerStatusFilter, setOfferStatusFilter\] = useState\('all'\)/);
});

test('dismisses the mobile keyboard when the agent submits offer search', () => {
  const searchInputStart = app.indexOf('accessibilityLabel="Search saved offers by buyer or co-buyer, property, price, status, or saved date"');
  const searchInputEnd = app.indexOf('value={offerSearch}', searchInputStart);
  assert.notEqual(searchInputStart, -1);
  assert.notEqual(searchInputEnd, -1);
  const searchInput = app.slice(searchInputStart, searchInputEnd);
  assert.match(searchInput, /returnKeyType="search"/);
  assert.match(searchInput, /onSubmitEditing=\{submitOfferSearch\}/);
  assert.match(app, /const submitOfferSearch = async \(\) => \{\s*Keyboard\.dismiss\(\)/);
  assert.match(app, /if \(!hasOfferSearchTokens\(query\) \|\| !workspace\.hasMoreOffers/);
});

test('limits the native offer-search field to the same bounded query length', () => {
  const searchInputStart = app.indexOf('accessibilityLabel="Search saved offers by buyer or co-buyer, property, price, status, or saved date"');
  const searchInputEnd = app.indexOf('value={offerSearch}', searchInputStart);
  assert.notEqual(searchInputStart, -1);
  assert.notEqual(searchInputEnd, -1);
  assert.match(app.slice(searchInputStart, searchInputEnd), /maxLength=\{160\}/);
});

test('keeps a one-tap search and status reset beside the mobile offer search', () => {
  const searchRowStart = app.indexOf('<View style={styles.offerSearchRow}>');
  const searchRowEnd = app.indexOf('</View>', searchRowStart);
  assert.notEqual(searchRowStart, -1);
  assert.notEqual(searchRowEnd, -1);
  const searchRow = app.slice(searchRowStart, searchRowEnd);
  assert.match(searchRow, /!!offerSearch \|\| offerStatusFilter !== 'all'/);
  assert.match(searchRow, /Clear offer search and status filter/);
  assert.match(searchRow, /Clear filters/);
  assert.match(searchRow, /onPress=\{clearOfferFilters\}/);
  assert.match(app, /ref=\{offerSearchInputRef\}/);
  assert.match(app, /resetOfferFiltersAndReturnFocus\(\{/);
  assert.match(searchRow, /accessibilityHint="Shows all offers currently loaded in your workspace\."/);
});

test('returns focus to offer search after clearing search and status filters', () => {
  const calls = [];
  const searchInputRef = { current: { focus: () => calls.push('focus') } };
  let frameCallback;
  resetOfferFiltersAndReturnFocus({
    clearSearch: () => calls.push('clear-search'),
    setStatusFilter: value => calls.push(`status:${value}`),
    searchInputRef,
    scheduleFrame: callback => { frameCallback = callback; },
  });

  assert.deepEqual(calls, ['clear-search', 'status:all']);
  assert.equal(typeof frameCallback, 'function');
  frameCallback();
  assert.deepEqual(calls, ['clear-search', 'status:all', 'focus']);
});

test('dismisses the search keyboard when the agent switches offer status filters', () => {
  assert.match(app, /const selectOfferStatusFilter = \(statusFilter\) => \{\s*Keyboard\.dismiss\(\);\s*setOfferStatusFilter\(statusFilter\);\s*\};/);
  assert.match(app, /onPress=\{\(\) => selectOfferStatusFilter\(filter\.value\)\}/);
});
