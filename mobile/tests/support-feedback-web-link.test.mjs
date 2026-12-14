import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { openSupportFeedback, SUPPORT_FEEDBACK_FALLBACK_MESSAGE, SUPPORT_FEEDBACK_WEB_URL } from '../src/navigation/support-feedback-web-link.mjs';

const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');
const profile = appSource.slice(
  appSource.indexOf('function ProfileScreen('),
  appSource.indexOf('function OfferDraftEditor(')
);

test('opens the authenticated, existing HomeOfferFlow feedback workflow', async () => {
  const opened = [];
  await openSupportFeedback({ openURL: async url => opened.push(url) });
  assert.deepEqual(opened, [SUPPORT_FEEDBACK_WEB_URL]);
  const url = new URL(SUPPORT_FEEDBACK_WEB_URL);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.searchParams.get('pwa_action'), 'feedback');
});

test('reports platform URL opener failures', async () => {
  await assert.rejects(openSupportFeedback({ openURL: async () => { throw new Error('browser unavailable'); } }), /browser unavailable/);
  await assert.rejects(openSupportFeedback({}), /platform URL opener is required/);
  assert.match(SUPPORT_FEEDBACK_FALLBACK_MESSAGE, /www\.homeofferflow\.com\/\?pwa_action=feedback/);
  assert.match(SUPPORT_FEEDBACK_FALLBACK_MESSAGE, /sign in with your agent email/);
  assert.doesNotMatch(appSource, /openSupportFeedback\(Linking\)/);
});

test('Profile offers an accessible help and form-request route', () => {
  assert.match(profile, /Get help or request a form/);
  assert.match(profile, /accessibilityHint="Opens support inside HomeOfferFlow/);
  assert.match(profile, /onPress=\{onOpenSupport\}/);
  assert.match(appSource, /onOpenSupport=\{openSupportPage\}/);
});
