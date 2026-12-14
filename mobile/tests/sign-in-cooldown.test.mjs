import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addSignInResendCooldown,
  getSignInResendCooldownSeconds,
  SIGN_IN_RESEND_COOLDOWN_MS
} from '../src/auth/sign-in-cooldown.mjs';

test('resend cooldown is bound to a trimmed case-insensitive email', () => {
  const cooldowns = addSignInResendCooldown([], ' Agent@example.com ', 1000);
  assert.equal(cooldowns[0].email, 'agent@example.com');
  assert.equal(getSignInResendCooldownSeconds('AGENT@example.com', cooldowns, 1000), 30);
  assert.equal(getSignInResendCooldownSeconds('other@example.com', cooldowns, 1000), 0);
});

test('resend countdown rounds up and expires after thirty seconds', () => {
  const cooldowns = addSignInResendCooldown([], 'agent@example.com', 1000);
  assert.equal(cooldowns[0].availableAt, 1000 + SIGN_IN_RESEND_COOLDOWN_MS);
  assert.equal(getSignInResendCooldownSeconds('agent@example.com', cooldowns, 2001), 29);
  assert.equal(getSignInResendCooldownSeconds('agent@example.com', cooldowns, 31000), 0);
});

test('sending to another address does not clear the first address cooldown', () => {
  const first = addSignInResendCooldown([], 'first@example.com', 1000);
  const both = addSignInResendCooldown(first, 'second@example.com', 5000);
  assert.equal(getSignInResendCooldownSeconds('first@example.com', both, 6000), 25);
  assert.equal(getSignInResendCooldownSeconds('second@example.com', both, 6000), 29);
});

test('blank email and missing cooldown never show a retry delay', () => {
  assert.equal(getSignInResendCooldownSeconds('', null, 1000), 0);
  assert.equal(getSignInResendCooldownSeconds('agent@example.com', null, 1000), 0);
});
