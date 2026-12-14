import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { IABS_MANAGEMENT_WEB_URL, openIabsManagement } from '../src/navigation/iabs-web-link.mjs';

const appSource = readFileSync(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');

test('opens the canonical HomeOfferFlow IABS profile shortcut', async () => {
  const opened = [];
  await openIabsManagement({ openURL: async (url) => opened.push(url) });
  assert.deepEqual(opened, ['https://www.homeofferflow.com/?pwa_action=iabs_management']);
  assert.equal(new URL(IABS_MANAGEMENT_WEB_URL).protocol, 'https:');
});

test('reports platform URL opener failures to the caller', async () => {
  await assert.rejects(openIabsManagement({ openURL: async () => { throw new Error('browser unavailable'); } }), /browser unavailable/);
  await assert.rejects(openIabsManagement({}), /platform URL opener is required/);
});

test('Profile uses native IABS controls instead of the retained browser fallback helper', () => {
  assert.ok(appSource.includes('<NativeIabsCard onLoad={onIabsLoad}'));
  assert.ok(appSource.includes('onIabsChoose={chooseMyIabs}'));
  assert.ok(!appSource.includes('openIabsManagement(Linking)'));
});
