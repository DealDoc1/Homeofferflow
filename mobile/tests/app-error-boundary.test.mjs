import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { HOME_OFFER_FLOW_WEB_URL, openHomeOfferFlowWebFallback } from '../src/navigation/open-homeofferflow-web-fallback.mjs';
import { AGENT_ONBOARDING_URL } from '../src/navigation/agent-onboarding-link.mjs';

const source = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const boundary = source.slice(source.indexOf('class AppErrorBoundary'), source.indexOf('function HomeOfferFlowApp'));

test('native app catches render failures and exposes a retry action', () => {
  assert.match(boundary, /static getDerivedStateFromError\(\)[\s\S]*?return \{ hasError: true \}/);
  assert.match(boundary, /errorHeadingRef = React\.createRef\(\);/);
  assert.match(boundary, /componentDidCatch\(\) \{\s*requestAnimationFrame\(\(\) => \{\s*const heading = this\.errorHeadingRef\.current;\s*if \(heading\) AccessibilityInfo\.sendAccessibilityEvent\(heading, 'focus'\);\s*\}\);\s*\}/);
  assert.match(boundary, /<Text ref=\{this\.errorHeadingRef\} accessible accessibilityRole="header" style=\{styles\.stateTitle\}>HomeOfferFlow couldn’t open<\/Text>/);
  assert.match(boundary, /retry = \(\) => this\.setState\(\{ hasError: false, webOpenError: false \}\)/);
  assert.match(boundary, /accessibilityRole="button" accessibilityState=\{\{ disabled: this\.state\.webOpening \}\} disabled=\{this\.state\.webOpening\} onPress=\{this\.retry\}/);
  assert.match(boundary, /webFallbackLock = \{ current: false \};/);
  assert.match(boundary, /openWebFallback = \(\) => runSingleFlightAction\(this\.webFallbackLock, async \(\) => \{[\s\S]*?setState\(\{ webOpening: true, webOpenError: false \}\)[\s\S]*?openHomeOfferFlowWebFallback\(url => Linking\.openURL\(url\)\)[\s\S]*?finally \{\s*this\.setState\(\{ webOpening: false \}\)/);
  assert.match(boundary, /accessibilityState=\{\{ disabled: this\.state\.webOpening, busy: this\.state\.webOpening \}\} disabled=\{this\.state\.webOpening\} onPress=\{this\.openWebFallback\}/);
  assert.match(boundary, /this\.state\.webOpening \? 'Opening browser…' : 'Open HomeOfferFlow in browser'/);
  assert.match(source, /<AppErrorBoundary><HomeOfferFlowApp \/><\/AppErrorBoundary>/);
});

test('browser fallback opens the Agent Workspace transaction chooser', async () => {
  const opened = [];
  assert.equal(await openHomeOfferFlowWebFallback(async url => opened.push(url)), true);
  assert.equal(HOME_OFFER_FLOW_WEB_URL, AGENT_ONBOARDING_URL);
  assert.equal(new URL(HOME_OFFER_FLOW_WEB_URL).pathname, '/agents');
  assert.equal(new URL(HOME_OFFER_FLOW_WEB_URL).hash, '#transaction-start');
  assert.deepEqual(opened, [AGENT_ONBOARDING_URL]);
});

test('browser fallback reports unavailable openers and rejected opens', async () => {
  assert.equal(await openHomeOfferFlowWebFallback(null), false);
  assert.equal(await openHomeOfferFlowWebFallback(async () => { throw new Error('private platform error'); }), false);
});

test('recovery copy gives next steps without exposing technical or account data', () => {
  assert.match(boundary, /HomeOfferFlow couldn’t open/);
  assert.match(boundary, /Try again, or continue in HomeOfferFlow in your browser\. Sign in there if asked\./);
  assert.match(boundary, /Changes that were not saved may need to be entered again\./);
  assert.match(boundary, /The browser could not be opened\. Close and reopen HomeOfferFlow to try again\./);
  assert.doesNotMatch(boundary, /console\.(?:error|log)|this\.state\.error|error\.message/);
});
