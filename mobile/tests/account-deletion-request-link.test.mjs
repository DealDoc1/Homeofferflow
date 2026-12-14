import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACCOUNT_DELETION_SUPPORT_EMAIL,
  buildAccountDeletionRequestUrl,
  openAccountDeletionRequest
} from '../src/navigation/account-deletion-request-link.mjs';

test('opens a prefilled privacy request addressed to support for the signed-in account', async () => {
  const calls = [];
  await openAccountDeletionRequest({ openURL: async url => calls.push(url) }, 'agent@example.com');
  assert.equal(calls.length, 1);
  const url = new URL(calls[0]);
  assert.equal(url.protocol, 'mailto:');
  assert.equal(url.pathname, ACCOUNT_DELETION_SUPPORT_EMAIL);
  assert.equal(url.searchParams.get('subject'), 'Privacy Request');
  assert.match(url.searchParams.get('body'), /requesting deletion of my HomeOfferFlow account and associated personal data/i);
  assert.match(url.searchParams.get('body'), /HomeOfferFlow account email: agent@example\.com/);
  assert.match(url.searchParams.get('body'), /Please let me know if you need any additional information/);
});

test('asks the user to enter their account email if it is unavailable', () => {
  const url = new URL(buildAccountDeletionRequestUrl('  '));
  assert.match(url.searchParams.get('body'), /Enter the email address associated with your HomeOfferFlow account/);
});

test('reports when an email link opener is unavailable', async () => {
  await assert.rejects(openAccountDeletionRequest({}, 'agent@example.com'), /email link opener is required/i);
});
