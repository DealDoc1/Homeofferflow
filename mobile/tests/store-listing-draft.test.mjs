import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const listing = JSON.parse(await readFile(new URL('../store-listing/en-US.json', import.meta.url), 'utf8'));
const appConfig = JSON.parse(await readFile(new URL('../app.json', import.meta.url), 'utf8')).expo;

test('store listing title, subtitle, and descriptions fit current store limits', () => {
  assert.equal(listing.name, appConfig.name);
  assert.ok([...listing.name].length <= 30, 'store name is at most 30 characters');
  assert.ok([...listing.appleSubtitle].length <= 30, 'Apple subtitle is at most 30 characters');
  assert.ok([...listing.applePromotionalText].length <= 170, 'Apple promotional text is at most 170 characters');
  assert.ok([...listing.appleKeywords].length <= 100, 'Apple keyword field is at most 100 characters');
  assert.ok([...listing.googleShortDescription].length <= 80, 'Google short description is at most 80 characters');
  assert.ok([...listing.fullDescription].length <= 4000, 'Google full description is at most 4,000 characters');
});

test('store listing support, privacy, and marketing links use canonical HomeOfferFlow pages', () => {
  assert.equal(listing.privacyPolicyUrl, 'https://www.homeofferflow.com/privacy.html');
  assert.equal(listing.supportUrl, 'https://www.homeofferflow.com/support.html');
  assert.equal(listing.marketingUrl, 'https://www.homeofferflow.com/');
  assert.ok(listing.pendingBeforeSubmission.some(item => item.includes('App Privacy')));
  assert.ok(listing.pendingBeforeSubmission.some(item => item.includes('Data safety')));
});

test('listing copy describes mobile boundaries and HomeOfferFlow as software', () => {
  assert.match(listing.fullDescription, /Some workflows open in the HomeOfferFlow web workspace/);
  assert.match(listing.fullDescription, /provides software tools/);
  assert.doesNotMatch(listing.fullDescription, /guaranteed|best|#1|free/i);
});
