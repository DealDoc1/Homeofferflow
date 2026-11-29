const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
const helpers = html.slice(html.indexOf('  function adminSafe('), html.indexOf('  // Event metadata is inserted'));

function context(metrics = {}) {
  const result = { metrics, sellerLeads: [], escapeAttr: value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;') };
  vm.createContext(result);
  vm.runInContext(helpers, result);
  return result;
}

function renderCard(title, metrics) {
  const titleAt = html.indexOf(`>${title}</div>`);
  assert.ok(titleAt > 0);
  const start = html.lastIndexOf('<div class="admin-metric">', titleAt);
  const end = html.indexOf('<div class="admin-metric">', titleAt);
  const sandbox = context(metrics);
  vm.runInContext('rendered = `' + html.slice(start, end) + '`;', sandbox);
  return sandbox.rendered;
}

test('repeat actions remain visible with event units rather than inflated conversion claims', () => {
  const sandbox = context();
  assert.equal(sandbox.adminLandingEventRate(6, 1), '600.0 per 100 landing views');
  assert.equal(sandbox.adminLandingEventRate(6, 5), '120.0 per 100 landing views');
  assert.equal(sandbox.adminLandingEventRate(0, 5), '0.0 per 100 landing views');
});

test('no denominator produces an explicit unavailable rate', () => {
  const sandbox = context();
  for (const views of [0, undefined, -1, Infinity, 'invalid']) {
    assert.equal(sandbox.adminLandingEventRate(6, views), 'no landing views recorded');
  }
});

test('channel summary includes direct starts without a recorded landing and escapes labels', () => {
  const sandbox = context();
  assert.equal(sandbox.adminChannelEventRateSummary({direct: 1}, {direct: 6, '<script>': 2}),
    'direct (600.0 per 100 landing views) · &lt;script&gt; (no landing views recorded)');
  assert.equal(sandbox.adminChannelEventRateSummary({}, {}), 'activity appears after the next landing visit or workspace start');
});

test('actual homebuyer card reports repeated and direct starts without percent conversion', () => {
  const rendered = renderCard('Homebuyer $99 Funnel', {
    homebuyerLandingViewCount: 5, homebuyerLandingOfferStartedCount: 6,
    homebuyerLandingOfferStartRate: 120,
    homebuyerLandingViewCountsByChannel: {unspecified: 1},
    homebuyerLandingOfferStartedCountsByChannel: {unspecified: 6, pwa: 2},
    homebuyerLandingOfferStartRatesByChannel: {unspecified: 600},
  });
  assert.match(rendered, /6 opened the guided workspace \(120\.0 per 100 landing views\)/);
  assert.match(rendered, /unspecified \(600\.0 per 100 landing views\)/);
  assert.match(rendered, /pwa \(no landing views recorded\)/);
  assert.match(rendered, /Counts include repeat actions and direct workspace entries/);
  assert.doesNotMatch(rendered, /channel conversion|120\.0%|600\.0%/i);
});

test('actual agent card keeps activity and recorded view counts distinct', () => {
  const rendered = renderCard('Agent Workspace Funnel', {
    agentLandingViewCount: 1, agentLandingCtaCount: 6, agentLandingCtaRate: 600,
    agentLandingViewCountsByChannel: {unspecified: 1},
    agentLandingCtaCountsByChannel: {unspecified: 6},
    agentLandingCtaRatesByChannel: {unspecified: 600},
  });
  assert.match(rendered, /6 continued to the workspace \(600\.0 per 100 landing views\)/);
  assert.match(rendered, /Agent channel activity:/);
  assert.match(rendered, /Counts include repeat actions and direct workspace entries/);
  assert.doesNotMatch(rendered, /Agent channel conversion|600\.0%/);
});

test('seller acquisition reports event units and retains starts without observed views', () => {
  const rendered = renderCard('Seller / FSBO Leads', {
    sellerLeadCount: 2, sellerLandingViewCount: 5, sellerLandingCtaCount: 6,
    sellerLandingCtaRate: 999, sellerLandingSupportPathsExpandedCount: 8,
    sellerLandingViewCountsByChannel: {organic: 1},
    sellerLandingCtaCountsByChannel: {organic: 6, seller_receipt: 2},
    sellerLandingCtaRatesByChannel: {organic: 999},
    sellerLandingViewCountsBySurface: {seller_landing: 1},
    sellerLandingCtaCountsBySurface: {seller_landing: 6, '<img>': 2},
    sellerLandingCtaRatesBySurface: {seller_landing: 999},
  });
  assert.match(rendered, /6 intake starts \(120\.0 per 100 landing views\)/);
  assert.match(rendered, /organic \(600\.0 per 100 landing views\)/);
  assert.match(rendered, /seller receipt \(no landing views recorded\)/);
  assert.match(rendered, /&lt;img&gt; \(no landing views recorded\)/);
  assert.match(rendered, /8 support-path expansions/);
  assert.match(rendered, /Repeat actions and direct intake entries/);
  assert.doesNotMatch(rendered, /channel conversion|surface conversion|; conversion|cohorts|visitors opened|999\.0%/i);
});

test('FSBO guide uses guide view units, including channels with no view', () => {
  const rendered = renderCard('Texas FSBO Guide Funnel', {
    fsboGuideViewCount: 1, fsboGuideCtaCount: 6, fsboGuideCtaRate: 999,
    fsboGuideViewCountsByChannel: {organic: 1},
    fsboGuideCtaCountsByChannel: {organic: 6, email: 2},
    fsboGuideCtaRatesByChannel: {organic: 999},
  });
  assert.match(rendered, /6 selected the free seller plan \(600\.0 per 100 guide views\)/);
  assert.match(rendered, /organic \(600\.0 per 100 guide views\)/);
  assert.match(rendered, /email \(no guide views recorded\)/);
  assert.match(rendered, /Repeat selections are activity/);
  assert.doesNotMatch(rendered, /channel conversion|999\.0%|per 100 landing views/i);
});


test('seller and guide cards distinguish missing views from measured zero activity', () => {
  const seller = renderCard('Seller / FSBO Leads', {sellerLandingCtaCount: 2});
  const guide = renderCard('Texas FSBO Guide Funnel', {fsboGuideCtaCount: 2});
  assert.match(seller, /2 intake starts \(no landing views recorded\)/);
  assert.match(guide, /2 selected the free seller plan \(no guide views recorded\)/);
  const zero = renderCard('Texas FSBO Guide Funnel', {fsboGuideViewCount: 3});
  assert.match(zero, /0 selected the free seller plan \(0\.0 per 100 guide views\)/);
});
