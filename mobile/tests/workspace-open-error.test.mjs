import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { workspaceOpenFailureMessage } from '../src/navigation/workspace-open-error.mjs';

const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');

test('gives each failed native handoff a manual route to the same workflow', () => {
  const cases = [
    ['offer', 'find this offer under Offers'],
    ['startOffer', 'choose Start an offer or Start a transaction'],
    ['reuseTerms', 'choose Start an offer using terms'],
    ['guidedForms', 'open Guided Forms from the agent dashboard'],
    ['representation', 'choose the buyer representation agreement or Tenant Representation from the agent dashboard'],
    ['listingTools', 'open Listing Tools and choose For Sale or For Lease'],
    ['preparedDocuments', 'open Guided Forms and use Find a saved document']
  ];
  for (const [action, nextStep] of cases) {
    const message = workspaceOpenFailureMessage(action);
    assert.match(message, /Check your connection and try again/);
    assert.match(message, /open homeofferflow\.com in your browser, sign in/);
    assert.ok(message.includes(nextStep));
  }
});

test('rejects unsupported failure actions rather than showing generic misleading help', () => {
  assert.throws(() => workspaceOpenFailureMessage('deleteOffer'), /supported workspace action/);
});

test('uses a matching manual recovery instruction in each native handoff alert', () => {
  assert.doesNotMatch(app, /workspaceOpenFailureMessage\('offer'\)/);
  assert.doesNotMatch(app, /workspaceOpenFailureMessage\('startOffer'\)/);
  assert.match(app, /Alert\.alert\('Couldn’t open document packages','Your saved packages are unchanged/);
  assert.doesNotMatch(app, /workspaceOpenFailureMessage\('representation'\)/);
  assert.match(app, /Alert\.alert\('Couldn’t open agreements','Your saved agreements are unchanged/);
  assert.match(app, /Alert\.alert\('Couldn’t open listing tools','Your saved listings are unchanged/);
  assert.doesNotMatch(app, /workspaceOpenFailureMessage\('listingTools'\)/);
  assert.doesNotMatch(app, /workspaceOpenFailureMessage\('preparedDocuments'\)/);
  assert.doesNotMatch(app, /workspaceOpenFailureMessage\('reuseTerms'\)/);
});
