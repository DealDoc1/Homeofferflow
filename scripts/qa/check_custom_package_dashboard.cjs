// Offline browser exercise of the actual package UI and current application CSS.
// Uses a fresh browser profile and intercepts every request; never opens accounts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const modules = process.env.HOF_UI_QA_MODULES;
const output = process.env.HOF_UI_QA_OUTPUT;
assert.ok(modules && path.isAbsolute(modules), 'Supply existing local browser-test dependencies.');
assert.ok(output && path.isAbsolute(output), 'Supply a private output directory outside repositories.');
for (let p = output;; p = path.dirname(p)) {
  assert.ok(!fs.existsSync(path.join(p, '.git')), 'Keep private browser artifacts outside repositories.');
  if (p === path.dirname(p)) break;
}
fs.mkdirSync(output, { recursive: true, mode: 0o700 });
const { chromium } = require(path.join(modules, 'playwright'));
const catalog = JSON.parse(execFileSync(process.env.HOF_UI_QA_PYTHON || 'python3', ['-c',
  'import json; from lib.custom_document_package import public_catalog; print(json.dumps(public_catalog()))'],
  { cwd: root, encoding: 'utf8' }));
catalog.profileDocuments = { IABS: { status: 'available' } };
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(match => match[1]).join('\n');
const script = fs.readFileSync(path.join(root, 'assets/agent-custom-document-package.js'), 'utf8');
const errorScript = html.match(/<script id="hof-customer-action-error-v1">([\s\S]*?)<\/script>/)?.[1];
assert.ok(errorScript, 'Use the actual production customer error sanitizer.');
const scaffold = `<html><head><style>${css}</style></head><body>
  <main style="padding:24px"><h1>Agent workspace</h1><button class="btn-secondary" id="packageEntry"
  onclick="window.hofOpenCustomDocumentPackage(undefined,null,this)">Custom document package</button>
  <section id="accountPanelRelationships"></section><section id="accountPanelSeller"></section></main></body></html>`;
const receipt = { providerRequests: 0, externalRequests: 0, viewports: [] };
let browser;
async function runViewport(viewport) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let draft = null;
  const saves = [];
  let sends = 0;
  let sendAttempts = 0;
  let reviewToken = 'a'.repeat(64);
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const candidates = () => ids.map((id, i) => ({ id, formCode: [draft.documents.find(code => !['IABS', 'TXR-1506'].includes(code)), 'TXR-1506'][i],
    documentCodes: [[draft.documents.find(code => !['IABS', 'TXR-1506'].includes(code))], ['TXR-1506']][i], clientNames: draft.clientInfo.parties.map(p => p.name),
    status: 'draft', signingAvailability: i === 0 ? 'this_package' : 'available', updatedAt: '2026-12-04T12:00:00Z' }));
  const disclosureCandidates = () => draft.documents.includes('TREC-55-1') ? [{
    id: ids[0], sourceKind: 'seller_disclosure', formCode: 'TREC-55-1',
    documentCodes: ['TREC-55-1', 'TREC-61-0'], clientNames: draft.clientInfo.parties.map(p => p.name),
    propertyAddress: '100 Fictional QA Lane', status: 'draft', signingAvailability: 'available',
    updatedAt: '2026-12-06T00:00:00Z' }] : [];
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== 'http://hof-ui.test') { receipt.externalRequests++; return route.abort(); }
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: scaffold });
    const body = request.postDataJSON();
    const action = body?.action;
    let result;
    if (url.pathname === '/api/admin-dashboard') {
      if (action === 'get_agent_document_package_catalog') result = { catalog };
      else if (action === 'list_agent_document_package_drafts') result = { drafts: draft ? [{ ...draft,
        clientNames: draft.clientInfo.parties.map(p => p.name) }] : [] };
      else if (action === 'validate_agent_document_package_selection') result = { selection: {
        transaction: body.transaction, documents: body.documents } };
      else if (action === 'save_agent_document_package_draft') {
        saves.push(body);
        if (saves.length === 1) return route.fulfill({ status: 503, json: { error: 'Fictional uncertain-save test.' } });
        if (saves.length === 2) assert.equal(body.clientRequestId, saves[0].clientRequestId, 'Retry must reuse its create attempt.');
        draft = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', transaction: body.transaction,
          documents: body.documents, clientInfo: body.clientInfo, version: 1, status: 'draft',
          saved: true, sent: false, deliveryTracked: false };
        result = { draft };
      } else if (action === 'get_agent_document_package_draft') result = { draft };
      else if (action === 'list_agent_document_package_prepared_drafts') {
        assert.deepEqual(Object.keys(body).sort(), draft.documents.includes('TREC-55-1')
          ? ['action', 'includeDisclosures', 'packageId'] : ['action', 'packageId']);
        assert.equal(body.packageId, draft.id);
        result = { drafts: [...candidates(), { ...candidates()[0],
          id: '33333333-3333-4333-8333-333333333333', signingAvailability: 'other_request' },
          ...disclosureCandidates(), ...disclosureCandidates().map(row => ({...row,
            id:'44444444-4444-4444-8444-444444444444',propertyAddress:'200 Different QA Lane',clientNames:['Another QA Seller']}))] };
      }
      else if (action === 'validate_agent_document_package_agreements') {
        if (disclosureCandidates().length) {
          assert.deepEqual(body.agreementIds, ids);
          assert.deepEqual(body.disclosureIds, [ids[0]], 'Source type must distinguish identical UUIDs');
        }
        result = { package: {
        packageId: draft.id, compatible: true, agreements: [...candidates(), ...disclosureCandidates()], combinedSigningAvailable: true, sent: false } };
      }
      else if (action === 'preview_agent_document_package_signing') result = { preview: {
        packageId: draft.id, packageFingerprint: reviewToken, documents: [...candidates(), ...disclosureCandidates()].map(p => ({ ...p, fieldCount: 10, ...(['TXR-1101', 'TXR-1102'].includes(p.formCode) ? { listingPacket: { included: ['QA listing agreement', 'QA included lead disclosure', ...(draft.documents.includes('TREC-55-1') ? ['Seller disclosure (separate file in this package)'] : [])], pending: draft.documents.includes('TREC-55-1') ? [] : ['QA disclosure to prepare separately'], otherDocuments: 'QA survey', remainingActions: ['Deliver QA reports separately'] } } : {}) })),
        informationDocuments: ['IABS'], combinedSigningAvailable: true, sent: false, providerRequestCreated: false,
        recipients: [...draft.clientInfo.parties, { name: 'QA Associate', email: 'qa-agent@example.test' }] } };
      else if (action === 'send_agent_document_package') {
        if (disclosureCandidates().length) {
          assert.deepEqual(body.agreementIds, ids);
          assert.deepEqual(body.disclosureIds, [ids[0]]);
        }
        if (draft.transaction !== 'buyer') return route.fulfill({ status: 409, json: {
          error: 'Please open the form’s existing signing request or prepare a new copy. This form is already reserved or unavailable.' } });
        sendAttempts++;
        assert.equal(body.confirmedPackageFingerprint, reviewToken);
        if (sendAttempts === 1) {
          reviewToken = 'b'.repeat(64);
          return route.fulfill({ status: 409, json: { error: 'Fictional changed-package test.' } });
        }
        sends++;
        assert.deepEqual(body.agreementIds, ids);
        assert.deepEqual(Object.keys(body).sort(), ['action', 'agreementIds', 'confirmedPackageFingerprint', 'packageId']);
        draft.status = 'sent'; draft.sent = true; draft.deliveryTracked = true;
        result = { package: { ...draft, signwellStatus: 'sent', message: 'Fictional package sent.' } };
      } else throw Error(`Unexpected UI action: ${action}`);
    } else if (url.pathname === '/api/signwell-status') {
      if (action === 'download_completed_pdf') return route.fulfill({ contentType: 'application/pdf', body: '%PDF-fictional-ui-fixture' });
      draft.status = 'signed'; draft.signwellStatus = 'completed';
      result = { status: 'Buyer Signatures Complete', updatedCustomDocumentPackage: draft };
    } else throw Error(`Unexpected local request: ${url.pathname}`);
    return route.fulfill({ json: { ok: true, ...result } });
  });
  await page.goto('http://hof-ui.test/');
  await page.evaluate(() => {
    window.hofAuth = { session: { access_token: 'fictional-local-only', user: { id: 'qa-agent' } } };
    window.__qaSeparateWorkflows = [];
    window.hofOpenTxr1101Draft = () => window.__qaSeparateWorkflows.push('seller_listing');
    window.hofOpenTxr1102Draft = () => window.__qaSeparateWorkflows.push('lease_listing');
    window.openSellerDisclosureDraftWorkspace = () => window.__qaSeparateWorkflows.push('seller_disclosure');
  });
  await page.addScriptTag({ content: errorScript });
  await page.addScriptTag({ content: script });
  const snapshot = async name => {
    const file = path.join(output, `${viewport.width}-${name}.png`);
    await page.screenshot({ path: file, fullPage: true }); fs.chmodSync(file, 0o600);
  };
  for (const transaction of ['buyer', 'seller', 'tenant', 'landlord']) {
    await page.locator('#packageEntry').click();
    await page.locator(`[data-package-transaction="${transaction}"]`).click();
    await page.locator('#hofCustomPackageSearch').waitFor({ state: 'visible' });
    await page.locator('#hofCustomPackageSearch').pressSequentially('TXR 1507');
    assert.equal(await page.locator('#hofCustomPackageSearch').inputValue(), 'TXR 1507');
    await page.locator('#hofCustomPackageClearSearch').click();
    const metrics = await page.locator('#hofCustomPackageSearch').evaluate(el => ({
      color: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor,
      width: el.getBoundingClientRect().width, viewport: innerWidth,
      overflow: document.documentElement.scrollWidth > innerWidth }));
    assert.equal(metrics.overflow, false);
    assert.ok(metrics.width <= metrics.viewport);
    assert.notEqual(metrics.color, metrics.background);
    await snapshot(`${transaction}-library`);
    if (transaction === 'seller') {
      assert.equal(await page.locator('input[value="TREC-55-1"]').isDisabled(), false);
      assert.equal(await page.locator('input[value="TREC-61-0"]').isDisabled(), true);
      await page.locator('input[value="TREC-55-1"]').check();
      assert.equal(await page.locator('input[value="TREC-61-0"]').isDisabled(), false);
    }
    await page.locator('#hofCustomPackageCancel').click();
  }
  await page.locator('#packageEntry').click();
  await page.locator('[data-package-transaction="buyer"]').click();
  await page.getByRole('button', { name: 'Start with short form', exact: true }).click();
  await page.locator('#hofCustomPackageContinue').click();
  await page.locator('[name="clientName"]').fill('QA Buyer One');
  await page.locator('[name="clientEmail"]').fill('qa-one@example.test');
  await page.locator('#hofCustomPackageAddClient').click();
  await page.locator('[name="clientName"]').nth(1).fill('QA Buyer Two');
  await page.locator('[name="clientEmail"]').nth(1).fill('qa-two@example.test');
  await snapshot('client-details');
  await page.locator('#hofCustomPackageContinue').click();
  await page.waitForFunction(() => document.querySelector('#hofCustomPackageStatus').textContent.includes('couldn’t confirm'));
  assert.equal(await page.locator('[name="clientName"]').first().inputValue(), 'QA Buyer One');
  await page.locator('#hofCustomPackageContinue').click();
  await page.locator('[data-candidate-index="0"]').waitFor();
  assert.equal(await page.locator('[data-candidate-index="0"]').isDisabled(), false);
  assert.equal(await page.locator('[data-candidate-index="2"]').isDisabled(), true);
  assert.ok((await page.locator('[data-candidate-index="2"]').locator('..').textContent()).includes('Prepare a new copy'));
  await snapshot('prepared-availability');
  await page.locator('[data-candidate-index="2"]').scrollIntoViewIfNeeded();
  await snapshot('prepared-other-request');
  await page.locator('#hofCustomPackageCancel').click();
  await page.locator('#packageEntry').click();
  await page.locator('[data-package-transaction="buyer"]').click();
  await page.locator('[data-draft-id]').click();
  await page.locator('[data-candidate-index="0"]').check();
  assert.equal(await page.locator('#hofCustomPackageCheck').isDisabled(), true, 'Missing selected notice must block checking.');
  await page.locator('[data-candidate-index="1"]').check();
  await page.locator('#hofCustomPackageCheck').click();
  await page.locator('#hofCustomPackagePreview').click();
  await page.locator('#hofCustomPackageSend').waitFor({ state: 'visible' });
  assert.equal(sends, 0, 'Selection/save/check/review must not send.');
  assert.equal(await page.locator('#hofCustomPackageSaved').isVisible(), false, 'Recent rows must not compete with the current package review.');
  await page.locator('#hofCustomPackagePreviewDetails').scrollIntoViewIfNeeded();
  await snapshot('signer-review');
  await page.locator('#hofCustomPackageSend').click();
  await page.waitForFunction(() => document.querySelector('#hofCustomPackageSend').hidden);
  assert.equal(sends, 0, 'Changed review must not send.');
  await snapshot('changed-review');
  await page.locator('#hofCustomPackagePreview').click();
  await page.locator('#hofCustomPackageSend').click();
  await page.locator('#hofCustomPackageRefresh').waitFor({ state: 'visible' });
  assert.equal(sends, 1);
  await page.locator('#hofCustomPackageRefresh').click();
  await page.locator('#hofCustomPackageDownload').waitFor({ state: 'visible' });
  const download = page.waitForEvent('download');
  await page.locator('#hofCustomPackageDownload').click();
  assert.equal((await download).suggestedFilename(), 'HomeOfferFlow-completed-document-package.pdf');
  assert.equal(await page.locator('#hofCustomPackageSaved').isVisible(), false);
  await snapshot('signed-status');
  await page.evaluate(() => window.hofClearCustomDocumentPackage());
  assert.equal(await page.locator('#hofCustomDocumentPackage').count(), 0);
  assert.deepEqual(errors, []);
  for (const transaction of ['seller', 'landlord']) {
    draft = null;
    await page.locator('#packageEntry').click();
    await page.locator(`[data-package-transaction="${transaction}"]`).click();
    await page.getByRole('button', { name: transaction === 'seller' ? 'Start seller packet' : 'Start lease listing packet', exact: true }).click();
    await page.locator('#hofCustomPackageContinue').click();
    await page.locator('[name="clientName"]').fill('QA Listing Client');
    await page.locator('[name="clientEmail"]').fill('qa-listing@example.test');
    await page.locator('#hofCustomPackageContinue').click();
    assert.equal(await page.locator('[data-candidate-index="2"]').isDisabled(), true);
    assert.equal(await page.locator('[data-candidate-index="0"]').isDisabled(), false);
    await page.locator('[data-candidate-index="0"]').check();
    await page.locator('[data-candidate-index="1"]').check();
    await page.locator('#hofCustomPackageCheck').click();
    await page.locator('#hofCustomPackagePreview').click();
    await page.locator('#hofCustomPackageSend').waitFor({ state: 'visible' });
    const review = page.locator('#hofCustomPackagePreviewDetails');
    assert.ok((await review.textContent()).includes('QA included lead disclosure'));
    assert.ok((await review.textContent()).includes('Not included; prepare separately'));
    assert.ok((await review.textContent()).includes('Deliver QA reports separately'));
    assert.equal(sends, 1, 'Listing save/check/review must not send.');
    await review.scrollIntoViewIfNeeded();
    await snapshot(`${transaction}-listing-review`);
    await page.locator('#hofCustomPackageSend').scrollIntoViewIfNeeded();
    const sendBounds = await page.locator('#hofCustomPackageSend').boundingBox();
    assert.ok(sendBounds && sendBounds.y >= 0 && sendBounds.y + sendBounds.height <= viewport.height,
      'Listing send must be reachable within the mobile or desktop viewport.');
    await snapshot(`${transaction}-listing-send`);
    await page.locator('#hofCustomPackageSend').click();
    await page.waitForFunction(() => document.querySelector('#hofCustomPackageSend').hidden);
    assert.ok((await page.locator('#hofCustomPackageCheckStatus').textContent()).includes('prepare a new copy'));
    assert.equal(await page.locator('[data-candidate-index="0"]').isChecked(), true);
    assert.equal(await page.locator('[data-candidate-index="1"]').isChecked(), true);
    assert.equal(sends, 1, 'A reserved listing source must never send a second request.');
    await snapshot(`${transaction}-reservation-conflict`);
    await page.evaluate(() => window.hofClearCustomDocumentPackage());
  }
  assert.deepEqual(errors, []);
  draft = null;
  await page.locator('#packageEntry').click();
  await page.locator('[data-package-transaction="seller"]').click();
  await page.getByRole('button', { name: 'Start seller packet', exact: true }).click();
  await page.locator('input[value="TREC-55-1"]').check();
  await page.locator('input[value="TREC-61-0"]').check();
  await page.locator('#hofCustomPackageContinue').click();
  await page.locator('[name="clientName"]').fill('QA Disclosure Seller');
  await page.locator('[name="clientEmail"]').fill('qa-disclosure@example.test');
  await page.locator('#hofCustomPackageContinue').click();
  await page.locator('[data-candidate-index="3"]').waitFor();
  assert.equal(await page.locator('[data-candidate-index="4"]').isDisabled(), true);
  assert.ok((await page.locator('[data-candidate-index="4"]').locator('..').textContent()).includes('Client names differ'));
  await page.locator('[data-candidate-index="0"]').check();
  await page.locator('[data-candidate-index="1"]').check();
  assert.equal(await page.locator('#hofCustomPackageCheck').isDisabled(), true, 'Selected disclosure must be present');
  await page.locator('[data-candidate-index="3"]').check();
  await snapshot('disclosure-prepared-forms');
  await page.locator('#hofCustomPackageCheck').click();
  await page.locator('#hofCustomPackagePreview').click();
  await page.locator('#hofCustomPackageSend').waitFor({ state: 'visible' });
  assert.ok((await page.locator('#hofCustomPackagePreviewDetails').textContent()).includes('Water Wells'));
  assert.ok(!(await page.locator('#hofCustomPackagePreviewDetails').textContent()).includes('QA disclosure to prepare separately'));
  assert.ok((await page.locator('#hofCustomPackagePreviewDetails').textContent()).includes('QA Disclosure Seller'));
  await page.locator('#hofCustomPackagePreviewDetails').scrollIntoViewIfNeeded();
  await snapshot('disclosure-package-review');
  await page.locator('#hofCustomPackageSend').scrollIntoViewIfNeeded();
  await snapshot('disclosure-package-send');
  await page.locator('#hofCustomPackageSend').click();
  await page.waitForFunction(() => document.querySelector('#hofCustomPackageSend').hidden);
  assert.equal(await page.locator('[data-candidate-index="3"]').isChecked(), true, 'Conflict preserves disclosure selection');
  assert.ok((await page.locator('#hofCustomPackageCheckStatus').textContent()).includes('prepare a new copy'));
  await page.evaluate(() => window.hofClearCustomDocumentPackage());
  assert.deepEqual(errors, []);
  const separateWorkflows = await page.evaluate(() => window.__qaSeparateWorkflows);
  assert.deepEqual(separateWorkflows, []);
  receipt.viewports.push({ separateWorkflows, width: viewport.width, height: viewport.height, transactionLibraries: 4, listingReviews: 2, reviewedDisclosurePackage: true,
    saveAttempts: saves.length, fictionalSends: sends, sendAttempts, staleReviewRecovered: true, reopened: true, signedDownload: true });
  await context.close();
}
(async () => {
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.HOF_UI_QA_BROWSER_PATH || undefined });
    await runViewport({ width: 1366, height: 1000 });
    await runViewport({ width: 390, height: 844 });
    assert.equal(receipt.externalRequests, 0);
    const file = path.join(output, 'receipt.json'); fs.writeFileSync(file, JSON.stringify(receipt, null, 2), { mode: 0o600 });
    process.stdout.write(JSON.stringify({ ok: true, ...receipt }) + '\n');
  } finally { await browser?.close(); }
})().catch(error => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
