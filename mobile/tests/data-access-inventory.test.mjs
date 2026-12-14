import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const inventory = JSON.parse(await readFile(new URL('data-access-inventory.json', root), 'utf8'));
const appConfig = JSON.parse(await readFile(new URL('app.json', root), 'utf8'));
const storeListing = JSON.parse(await readFile(new URL('store-listing/en-US.json', root), 'utf8'));
async function sourceFiles(directory, prefix = 'src') {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) files.push(...await sourceFiles(new URL(`${entry.name}/`, directory), path));
    else if (entry.isFile() && entry.name.endsWith('.mjs')) files.push(path);
  }
  return files;
}
const files = ['App.jsx', ...await sourceFiles(new URL('../src/', import.meta.url))];
const sources = new Map(await Promise.all(files.map(async path => [
  path, await readFile(new URL(path, root), 'utf8')
])));

test('inventory names every direct native Supabase table used by the app', () => {
  const actual = new Set();
  for (const source of sources.values()) {
    for (const match of source.matchAll(/\.from\(['"]([a-z][a-z0-9_]*)['"]\)/g)) actual.add(match[1]);
  }
  const listed = inventory.tables.map(item => item.name);
  assert.equal(new Set(listed).size, listed.length, 'table inventory entries must be unique');
  assert.deepEqual([...listed].sort(), [...actual].sort());
  for (const item of inventory.tables) {
    assert.ok(item.access && item.scope, `${item.name} must describe access and its ownership boundary`);
  }
});

test('inventory names every native application API endpoint and method', () => {
  const actual = new Set();
  for (const source of sources.values()) {
    for (const match of source.matchAll(/['"`](\/api\/[a-z0-9-]+|https:\/\/(?:www\.)?homeofferflow\.com\/api\/[a-z0-9-]+)/g)) {
      actual.add(match[1].replace(/^https:\/\/(?:www\.)?homeofferflow\.com/, ''));
    }
  }
  const listed = inventory.endpoints.map(item => item.path);
  assert.equal(new Set(listed).size, listed.length, 'endpoint inventory entries must be unique');
  assert.deepEqual([...listed].sort(), [...actual].sort());
  for (const item of inventory.endpoints) {
    const methods = item.methods || [item.method];
    assert.equal(new Set(methods).size, methods.length);
    assert.ok(methods.includes(item.method));
    assert.ok(methods.every(method => ['GET', 'POST', 'PUT'].includes(method)));
    if (item.sourceMethods) {
      assert.deepEqual(Object.keys(item.sourceMethods).sort(), [...item.sourceFiles].sort());
      assert.deepEqual([...new Set(Object.values(item.sourceMethods).flat())].sort(), [...methods].sort());
    }
    assert.ok(item.actions.length > 0 && item.scope, `${item.path} must describe actions and its authorization boundary`);
    assert.ok(item.sourceFiles.length > 0, `${item.path} must identify the mobile modules that call it`);
    for (const path of item.sourceFiles) {
      const source = sources.get(path);
      assert.ok(source, `${path} must be included in the scanned app sources`);
      assert.ok(source.includes(item.path), `${path} must contain ${item.path}`);
      const sourceMethods = item.sourceMethods?.[path] || methods;
      assert.ok(sourceMethods.length > 0 && sourceMethods.every(method => methods.includes(method)));
      for (const method of sourceMethods) {
        assert.ok(source.includes(`method: '${method}'`), `${path} must keep inventoried ${method}`);
      }
      const bearerSource = source.includes('Authorization: `Bearer ${accessToken}`')
        ? source
        : sources.get('src/auth/session-recovery-fetch.mjs');
      assert.match(bearerSource || '', /Authorization: `Bearer \$\{(?:accessToken|token)\}`/, `${path} must keep the request bearer-authenticated`);
      if (path === 'src/data/agent-workspace.mjs') {
        assert.match(source, /fetchWithSessionRecovery\(/, 'workspace activity requests must use the shared authenticated fetch');
      }
    }
  }
});

test('subscription display is inventoried as the authenticated read API, not direct table access', () => {
  const endpoint = inventory.endpoints.find(item => item.path === '/api/admin-dashboard');
  assert.ok(endpoint.methods.includes('POST'));
  assert.ok(endpoint.actions.includes('load_agent_subscription (read-only POST)'));
  assert.equal(inventory.tables.some(item => item.name === 'hof_subscriptions'), false);
  assert.match(sources.get('src/data/agent-workspace.mjs'), /action: 'load_agent_subscription'/);
});

test('native API modules share the canonical HomeOfferFlow host', () => {
  assert.equal(inventory.authentication[0].provider, 'Supabase Auth');
  const origin = sources.get('src/config/service-origin.mjs');
  assert.match(origin || '', /HOME_OFFER_FLOW_ORIGIN = 'https:\/\/www\.homeofferflow\.com'/);
  for (const path of ['src/api/offer-drafts.mjs', 'src/api/full-offer-drafts.mjs', 'src/api/signing-status.mjs', 'src/data/agent-workspace.mjs']) {
    assert.match(sources.get(path) || '', /HOME_OFFER_FLOW_ORIGIN/);
    assert.doesNotMatch(sources.get(path) || '', /https:\/\/homeofferflow\.com/);
  }
});

test('inventory names every native Supabase Auth operation used by the app', () => {
  const actual = new Set();
  for (const source of sources.values()) {
    for (const match of source.matchAll(/(?:\.auth\.(signInWithOtp|exchangeCodeForSession|getSession|onAuthStateChange|refreshSession|startAutoRefresh|stopAutoRefresh)|\.signOut\(\{\s*scope:\s*'(local|global)'\s*\})/g)) {
      actual.add(match[1] ? match[1] : `signOut(${match[2]})`);
    }
  }
  assert.deepEqual([...inventory.authentication[0].operations].sort(), [...actual].sort());
  assert.equal(inventory.authentication.length, 1);
  assert.equal(inventory.authentication[0].provider, 'Supabase Auth');
  assert.ok(inventory.authentication[0].scope);
});

test('store privacy draft stays aligned with the iOS app manifest and retains its review gate', () => {
  const draft = inventory.storePrivacyReview;
  const manifestEntries = appConfig.expo.ios.privacyManifests.NSPrivacyCollectedDataTypes;
  assert.equal(draft.status, 'draft_pending_signed_binary_and_sdk_review');
  assert.deepEqual([...draft.appleCollectedDataTypes].sort(),
    manifestEntries.map(entry => entry.NSPrivacyCollectedDataType).sort());
  assert.equal(draft.linkedToUser, true);
  assert.equal(draft.usedForTracking, false);
  assert.equal(draft.purpose, 'NSPrivacyCollectedDataTypePurposeAppFunctionality');
  assert.ok(manifestEntries.every(entry => entry.NSPrivacyCollectedDataTypeLinked === draft.linkedToUser));
  assert.ok(manifestEntries.every(entry => entry.NSPrivacyCollectedDataTypeTracking === draft.usedForTracking));
  assert.ok(manifestEntries.every(entry => entry.NSPrivacyCollectedDataTypePurposes.includes(draft.purpose)));
  assert.match(draft.reviewNote, /signed app binary and every included SDK before completing store privacy declarations/i);
  assert.ok(storeListing.pendingBeforeSubmission.some(item => /App Privacy.*Data safety/.test(item)));
});
