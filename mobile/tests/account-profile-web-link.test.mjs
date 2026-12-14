import assert from 'node:assert/strict';
import test from 'node:test';
import { ACCOUNT_PROFILE_WEB_URL, openAccountProfile } from '../src/navigation/account-profile-web-link.mjs';

test('opens the canonical HomeOfferFlow profile shortcut', async () => {
  const opened = [];
  await openAccountProfile({ openURL: async (url) => opened.push(url) });
  assert.deepEqual(opened, [ACCOUNT_PROFILE_WEB_URL]);
  assert.equal(new URL(ACCOUNT_PROFILE_WEB_URL).protocol, 'https:');
});

test('reports platform URL opener failures to the caller', async () => {
  await assert.rejects(openAccountProfile({ openURL: async () => { throw new Error('browser unavailable'); } }), /browser unavailable/);
  await assert.rejects(openAccountProfile({}), /platform URL opener is required/);
});
