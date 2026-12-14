import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  openSignInSupport,
  SIGN_IN_SUPPORT_FALLBACK_MESSAGE,
  SIGN_IN_SUPPORT_URL
} from '../src/navigation/sign-in-support-link.mjs';

const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');
const signInScreen = appSource.slice(appSource.indexOf('function SignInScreen('), appSource.indexOf('function SampleWorkspaceScreen('));
const sampleScreen = appSource.slice(appSource.indexOf('function SampleWorkspaceScreen('), appSource.indexOf('function ProfileScreen('));

test('opens the public sign-in support page without requiring an email app', async () => {
  const opened = [];
  await openSignInSupport({ openURL: async url => opened.push(url) });
  assert.deepEqual(opened, [SIGN_IN_SUPPORT_URL]);
  const url = new URL(SIGN_IN_SUPPORT_URL);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.hostname, 'www.homeofferflow.com');
  assert.equal(url.pathname, '/support.html');
});

test('provides a browser URL fallback when the device cannot open the support page', async () => {
  await assert.rejects(openSignInSupport({}), /platform URL opener is required/);
  assert.equal(SIGN_IN_SUPPORT_FALLBACK_MESSAGE, 'Open www.homeofferflow.com/support.html in your browser for sign-in help.');
  assert.doesNotMatch(appSource, /openSignInSupport\(Linking\)/);
});

test('sign-in and sample-workspace screens expose the same accessible support action', () => {
  for (const source of [signInScreen, sampleScreen]) {
    assert.match(source, /accessibilityRole="button" accessibilityLabel="Open HomeOfferFlow support for sign-in help"/);
    assert.match(source, /Shows sign-in help inside HomeOfferFlow\. Nothing is sent automatically\./);
    assert.match(source, /onPress=\{onOpenSignInSupport\}/);
  }
  assert.match(appSource, /onOpenSignInSupport=\{openSignInSupportPage\}/);
});
