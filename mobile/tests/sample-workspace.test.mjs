import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { SAMPLE_WORKSPACE_OFFERS } from '../src/data/sample-workspace.mjs';

const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');

test('sample workspace contains clearly fictional, read-only offer examples', () => {
  assert.equal(SAMPLE_WORKSPACE_OFFERS.length, 2);
  assert.deepEqual(SAMPLE_WORKSPACE_OFFERS.map(offer => offer.status), [
    'Signing in progress',
    'Draft, not sent',
  ]);
  assert.ok(SAMPLE_WORKSPACE_OFFERS.every(offer => /Example$/.test(offer.client)));
  assert.ok(SAMPLE_WORKSPACE_OFFERS.every(offer => !('id' in offer && offer.id.startsWith('hof_'))));
  assert.ok(Object.isFrozen(SAMPLE_WORKSPACE_OFFERS));
  assert.ok(SAMPLE_WORKSPACE_OFFERS.every(Object.isFrozen));
});

test('signed-out agents can preview examples and return to sign in without a demo account', () => {
  assert.match(appSource, /Explore a sample workspace/);
  assert.match(appSource, /if \(!session && demoMode\) return <><SampleWorkspaceScreen/);
  assert.match(appSource, /Back to sign in/);
  assert.match(appSource, /Fictional example data/);
  assert.match(appSource, /Nothing here is saved, shared, or sent/);
  const sampleScreen = appSource.slice(appSource.indexOf('function SampleWorkspaceScreen('), appSource.indexOf('function ProfileScreen('));
  assert.match(sampleScreen, /<AgentOnboardingButton onOpen=\{onOpenAgentOnboarding\} \/>/);
  assert.doesNotMatch(appSource, /The App Store and Google Play versions aren’t available yet/);
  assert.doesNotMatch(appSource.match(/function SampleWorkspaceScreen\([\s\S]*?\n\}/)?.[0] || '', /fetch\(|supabase\.|sendAgent|saveAgent/);
});
