const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('  async function runPurchaseSigningTest(');
const end = html.indexOf('  async function loadAdminDashboard(', start);
assert.ok(start >= 0 && end > start);

function harness(phase, message = 'Scoped result', extra = {}) {
  const nodes = Object.fromEntries(['Purchase', 'Showing', 'Amendment', 'ConsumerNotice', 'ListingLead', 'ListingPackage', 'LeaseListing', 'BuyerPackage', 'BuyerEmptyGroups', 'BuyerRecovery'].flatMap(scope => [
    ['admin' + scope + 'SigningTestStatus', { textContent: '' }],
    ['admin' + scope + 'SigningTestSend', { textContent: 'Send', disabled: ['ConsumerNotice','BuyerRecovery'].includes(scope) }],
  ]));
  const requests = [];
  const ctx = vm.createContext({ hofAuth: { session: { access_token: 'FAKE' } },
    document: { getElementById: id => nodes[id] },
    fetch: async (url, input) => { requests.push({ url, input }); return { ok: true, json: async () => ({ signingTest: { phase, message, ...extra } }) }; },
  });
  vm.runInContext(html.slice(start, end), ctx);
  return { ctx, nodes, requests };
}
for (const [scope, actionPrefix, widget] of [['purchase', 'purchase', 'Purchase'], ['showing', 'showing', 'Showing'], ['amendment', 'amendment', 'Amendment'], ['consumer-notice', 'consumer_notice', 'ConsumerNotice'], ['listing-lead', 'listing_lead', 'ListingLead'], ['listing-package', 'listing_package', 'ListingPackage'], ['lease-listing', 'lease_listing', 'LeaseListing'], ['buyer-package', 'buyer_package', 'BuyerPackage'], ['buyer-empty-groups', 'buyer_package_empty_groups', 'BuyerEmptyGroups']]) {
  for (const send of [false, true]) test(`${scope} ${send ? 'send' : 'check'} uses only its fixed action and status`, async () => {
    const h = harness('created'), button = { textContent: 'Original', disabled: false };
    await h.ctx.runPurchaseSigningTest(send, button, scope);
    assert.equal(h.requests.length, 1);
    assert.deepEqual(JSON.parse(h.requests[0].input.body), { action: `${send ? 'send' : 'check'}_${actionPrefix}_signing_test` });
    assert.equal(h.nodes[`admin${widget}SigningTestStatus`].textContent, 'Scoped result');
    assert.equal(h.nodes[`admin${widget}SigningTestSend`].disabled, true);
    for (const other of ['Purchase', 'Showing', 'Amendment', 'ConsumerNotice', 'ListingLead', 'ListingPackage', 'LeaseListing', 'BuyerPackage', 'BuyerEmptyGroups'].filter(value => value !== widget)) {
      assert.equal(h.nodes[`admin${other}SigningTestStatus`].textContent, '');
      assert.equal(h.nodes[`admin${other}SigningTestSend`].disabled, other === 'ConsumerNotice');
    }
    assert.equal(button.textContent, 'Original');
  });
}
test('not-started status permits only the selected test send control', async () => {
  const h = harness('not_started');
  await h.ctx.runPurchaseSigningTest(false, { textContent: 'Check' }, 'showing');
  assert.equal(h.nodes.adminShowingSigningTestSend.disabled, false);
});

test('buyer QA rejection shows the recorded status and keeps Send disabled', async () => {
  const message = 'SignWell rejected the test request (HTTP 400). No document ID was returned. The attempt remains reserved.';
  const h = harness('unconfirmed', message);
  const check = {textContent: 'Check', disabled: false};
  await h.ctx.runPurchaseSigningTest(false, check, 'buyer-package');
  assert.deepEqual(JSON.parse(h.requests[0].input.body), {action: 'check_buyer_package_signing_test'});
  assert.equal(h.nodes.adminBuyerPackageSigningTestStatus.textContent, message);
  assert.equal(h.nodes.adminBuyerPackageSigningTestSend.disabled, true);
  assert.equal(check.disabled, false);
});

test('an unknown or inherited scope never falls back to sending a purchase test', async () => {
  for (const scope of ['unknown', 'lease_listing', 'constructor', 'toString', '__proto__', '', null]) {
    const h = harness('not_started'), button = {textContent: 'Original', disabled: false};
    await h.ctx.runPurchaseSigningTest(true, button, scope);
    assert.equal(h.requests.length, 0);
    assert.equal(button.disabled, false);
    assert.equal(button.textContent, 'Original');
    assert.ok(Object.values(h.nodes).filter(node => 'textContent' in node).every(node => node.textContent === '' || node.textContent === 'Send'));
  }
});

test('a missing session never submits the lease QA action', async () => {
  const h = harness('not_started');
  h.ctx.hofAuth.session = null;
  await h.ctx.runPurchaseSigningTest(true, {textContent: 'Send'}, 'lease-listing');
  assert.equal(h.requests.length, 0);
});

test('an ambiguous lease QA response leaves send disabled and permits read-only checking', async () => {
  const h = harness('not_started');
  h.ctx.fetch = async () => { throw new Error('Synthetic timeout'); };
  const check = {textContent: 'Check', disabled: false};
  await h.ctx.runPurchaseSigningTest(false, check, 'lease-listing');
  assert.equal(h.nodes.adminLeaseListingSigningTestSend.disabled, true);
  assert.equal(check.disabled, false);
  assert.match(h.nodes.adminLeaseListingSigningTestStatus.textContent, /could not be confirmed/);
  assert.equal(h.nodes.adminPurchaseSigningTestStatus.textContent, '');
});

test('consumer-notice send starts disabled and requires a not-started check', async () => {
  assert.match(html, /id="adminConsumerNoticeSigningTestSend"[^>]*disabled/);
  const h = harness('not_started');
  h.nodes.adminConsumerNoticeSigningTestSend.disabled = true;
  await h.ctx.runPurchaseSigningTest(false, {textContent: 'Check'}, 'consumer-notice');
  assert.equal(h.nodes.adminConsumerNoticeSigningTestSend.disabled, false);
  for (const phase of ['started', 'created', 'unconfirmed', 'completed']) {
    const recorded = harness(phase);
    await recorded.ctx.runPurchaseSigningTest(false, {textContent: 'Check'}, 'consumer-notice');
    assert.equal(recorded.nodes.adminConsumerNoticeSigningTestSend.disabled, true);
  }
});

test('retained buyer recovery requires ready and uses only fixed same-draft actions', async () => {
  assert.match(html, /id="adminBuyerRecoverySigningTestSend"[^>]*disabled/);
  for (const phase of ['not_started', 'unconfirmed', 'reserved', 'sent', 'ready']) {
    const h = harness(phase);
    await h.ctx.runPurchaseSigningTest(false, {textContent:'Check'}, 'buyer-recovery');
    assert.deepEqual(JSON.parse(h.requests[0].input.body), {action:'check_retained_buyer_signing_test'});
    assert.equal(h.nodes.adminBuyerRecoverySigningTestSend.disabled, phase !== 'ready');
    assert.equal(h.nodes.adminBuyerPackageSigningTestStatus.textContent, '');
  }
  const h = harness('sent');
  await h.ctx.runPurchaseSigningTest(true, h.nodes.adminBuyerRecoverySigningTestSend, 'buyer-recovery');
  assert.deepEqual(JSON.parse(h.requests[0].input.body), {action:'recover_retained_buyer_signing_test'});
  assert.equal(h.nodes.adminBuyerRecoverySigningTestSend.disabled, true);
});

test('ambiguous recovery keeps Send disabled and allows read-only checking', async () => {
  const h = harness('ready');
  h.ctx.fetch = async () => {throw new Error('Timeout');};
  const check = {textContent:'Check',disabled:false};
  await h.ctx.runPurchaseSigningTest(false, check, 'buyer-recovery');
  assert.equal(h.nodes.adminBuyerRecoverySigningTestSend.disabled, true);
  assert.equal(check.disabled, false);
});

test('recognized buyer verification failures explain the stop without enabling Send', async () => {
  for (const message of [
    'The retained test is not an exact verified draft. Nothing was sent.',
    'The buyer specimen differs from its reviewed layout.',
    'The reviewed buyer QA source is unavailable. Nothing was sent.',
    'The retained buyer QA receipt changed. Nothing was sent.'
  ]) {
    const h = harness('ready');
    h.ctx.fetch = async () => ({ok: false, json: async () => ({error: message})});
    const check = {textContent: 'Check', disabled: false};
    await h.ctx.runPurchaseSigningTest(false, check, 'buyer-package');
    assert.equal(h.nodes.adminBuyerPackageSigningTestStatus.textContent, message + ' Send remains disabled.');
    assert.equal(h.nodes.adminBuyerPackageSigningTestSend.disabled, true);
    assert.equal(check.disabled, false);
    assert.equal(check.textContent, 'Check');
  }
});

test('unexpected server content and malformed responses remain hidden', async () => {
  for (const response of [
    {ok: false, json: async () => ({error: '<img src=x onerror=secret> raw provider secret'})},
    {ok: false, json: async () => {throw new Error('not JSON');}},
    {ok: false, json: async () => null}
  ]) {
    const h = harness('ready');
    h.ctx.fetch = async () => response;
    await h.ctx.runPurchaseSigningTest(false, {textContent: 'Check'}, 'buyer-package');
    assert.match(h.nodes.adminBuyerPackageSigningTestStatus.textContent, /could not be confirmed/);
    assert.doesNotMatch(h.nodes.adminBuyerPackageSigningTestStatus.textContent, /secret|img/);
    assert.equal(h.nodes.adminBuyerPackageSigningTestSend.disabled, true);
  }
});


test('retained status diagnosis never substitutes for verified readiness or prints arbitrary values', async () => {
  for (const [phase,status] of [['ready','draft'],['unconfirmed','created'],['unconfirmed','PRIVATE_LINK']]) {
    const h=harness(phase,'Scoped result',{providerState:{status,draft:null}});
    await h.ctx.runPurchaseSigningTest(false,{textContent:'Check'},'buyer-recovery');
    assert.equal(h.nodes.adminBuyerRecoverySigningTestSend.disabled,phase!=='ready');
    const message=h.nodes.adminBuyerRecoverySigningTestStatus.textContent;
    assert.match(message,/API status:/);
    assert.ok(!message.includes('PRIVATE_LINK'));
    assert.match(message,status==='PRIVATE_LINK'?/status: unknown/:new RegExp('status: '+status));
  }
});
