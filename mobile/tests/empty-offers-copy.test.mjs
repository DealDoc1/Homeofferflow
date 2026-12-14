import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getEmptyOffersCopy } from '../src/data/empty-offers-copy.mjs';

const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');

test('a fresh empty workspace keeps the first-use offers guidance', () => {
  assert.deepEqual(getEmptyOffersCopy('ready'), {
    title: 'No saved offers yet',
    message: 'Choose Start an offer above to prepare one now, or Create draft to save a buyer and optional price first.'
  });
  assert.match(app, /startingOffer \? 'Opening…' : 'Start an offer'/);
  assert.match(app, /<Text style=\{styles\.primaryButtonText\}>Create draft<\/Text>/);
});

test('an empty list during refresh is described as still checking', () => {
  const copy = getEmptyOffersCopy('refreshing');
  assert.match(copy.title, /Refreshing/);
  assert.match(copy.message, /last loaded list was empty/);
  assert.match(app, /const emptyOffersCopy = getEmptyOffersCopy\(workspaceLoadState\)/);
  assert.match(app, /accessibilityLiveRegion="polite" style={styles.emptyTitle}>{emptyOffersCopy.title}/);
});

test('an empty list after refresh failure does not claim there are no current offers', () => {
  const copy = getEmptyOffersCopy('stale');
  assert.equal(copy.title, 'No offers in the last loaded list');
  assert.match(copy.message, /couldn’t confirm your latest offers/);
  assert.match(copy.message, /Refresh your workspace/);
});
