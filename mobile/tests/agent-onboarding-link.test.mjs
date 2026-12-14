import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { AGENT_ONBOARDING_DISPLAY_URL, AGENT_ONBOARDING_URL, openAgentOnboarding } from '../src/navigation/agent-onboarding-link.mjs';
import { runSingleFlightAction } from '../src/data/single-flight-action.mjs';

const agentsPage = await readFile(fileURLToPath(new URL('../../agents.html', import.meta.url)), 'utf8');
const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');

test('opens the canonical agent transaction chooser without changing signup or billing state', async () => {
  assert.equal(AGENT_ONBOARDING_DISPLAY_URL, 'https://www.homeofferflow.com/agents');
  const opened = [];
  await openAgentOnboarding({ openURL: async (url) => opened.push(url) });
  const url = new URL(opened[0]);
  assert.equal(opened.length, 1);
  assert.equal(url.origin, 'https://www.homeofferflow.com');
  assert.equal(url.pathname, '/agents');
  assert.equal(url.searchParams.get('utm_source'), 'homeofferflow_mobile');
  assert.equal(url.searchParams.get('utm_medium'), 'native_app');
  assert.equal(url.hash, '#transaction-start');
  assert.equal(AGENT_ONBOARDING_URL, 'https://www.homeofferflow.com/agents?utm_source=homeofferflow_mobile&utm_medium=native_app#transaction-start');
  assert.match(agentsPage, /id="transaction-start"/);
});

test('requires the native platform URL opener', async () => {
  await assert.rejects(openAgentOnboarding({}), /platform URL opener/);
});

test('native account setup button shows progress and suppresses repeat opens', async () => {
  assert.match(appSource, /function AgentOnboardingButton\(\{ onOpen \}\)/);
  assert.match(appSource, /const open = \(\) => runSingleFlightAction\(openingLock/);
  assert.match(appSource, /Opening account setup…/);

  const lock = { current: false };
  let releaseOpen;
  const pendingOpen = new Promise((resolve) => { releaseOpen = resolve; });
  let opens = 0;
  const first = runSingleFlightAction(lock, async () => {
    opens += 1;
    await pendingOpen;
  });
  const second = await runSingleFlightAction(lock, async () => { opens += 1; });
  assert.equal(second, undefined);
  assert.equal(opens, 1);
  assert.equal(lock.current, true);
  releaseOpen();
  await first;
  assert.equal(lock.current, false);
});
