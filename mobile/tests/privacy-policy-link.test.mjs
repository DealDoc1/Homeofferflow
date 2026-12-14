import assert from 'node:assert/strict';
import test from 'node:test';
import { openPrivacyPolicy, PRIVACY_POLICY_URL } from '../src/navigation/privacy-policy-link.mjs';

test('opens the existing canonical HomeOfferFlow privacy policy', async () => {
  const calls = [];
  await openPrivacyPolicy({ openURL: async url => calls.push(url) });
  assert.deepEqual(calls, [PRIVACY_POLICY_URL]);
  assert.equal(PRIVACY_POLICY_URL, 'https://www.homeofferflow.com/privacy.html');
});

test('reports when the native browser link opener is unavailable', async () => {
  await assert.rejects(openPrivacyPolicy({}), /browser link opener is required/i);
});
