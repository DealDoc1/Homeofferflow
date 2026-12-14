import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { AGENT_AUTH_CALLBACK_URL, completeAgentMagicLink, GENERIC_SIGN_IN_RESPONSE, isValidAgentEmail, requestAgentMagicLink, SIGN_IN_REQUEST_UNCONFIRMED_RESPONSE } from '../src/auth/magic-link.mjs';

test('validates sign-in email consistently before requesting Auth', () => {
  for (const email of [' agent@example.com ', 'AGENT@EXAMPLE.COM', 'a+b@example.co.uk']) {
    assert.equal(isValidAgentEmail(email), true);
  }
  for (const email of ['', 'agent', 'agent@', 'agent@example', 'agent @example.com', `${'a'.repeat(243)}@example.com`]) {
    assert.equal(isValidAgentEmail(email), false);
  }
});

test('generic sign-in confirmation includes spam and junk folder recovery guidance', () => {
  assert.match(GENERIC_SIGN_IN_RESPONSE, /check your inbox for a sign-in link/);
  assert.match(GENERIC_SIGN_IN_RESPONSE, /check your spam or junk folder/);
  assert.match(GENERIC_SIGN_IN_RESPONSE, /confirm the address, and try again/);
  assert.doesNotMatch(GENERIC_SIGN_IN_RESPONSE, /was sent|account exists/i);
});

test('requests a passwordless link with normalized email and the app callback only', async () => {
  let request;
  const client = { auth: { async signInWithOtp(value) { request = value; return { error: null }; } } };
  const result = await requestAgentMagicLink(client, '  AGENT@EXAMPLE.COM ', AGENT_AUTH_CALLBACK_URL);
  assert.equal(result.ok, true);
  assert.equal(result.cooldown, true);
  assert.deepEqual(request, { email: 'agent@example.com', options: {
    emailRedirectTo: AGENT_AUTH_CALLBACK_URL, shouldCreateUser: false
  } });
});

test('rejects malformed email and redirect without calling Supabase', async () => {
  let requests = 0;
  const client = { auth: { async signInWithOtp() { requests += 1; return { error: null }; } } };
  assert.equal((await requestAgentMagicLink(client, 'not-an-email', 'homeofferflow-agent://auth/callback')).ok, false);
  assert.equal((await requestAgentMagicLink(client, 'not-an-email', 'homeofferflow-agent://auth/callback')).cooldown, false);
  assert.equal((await requestAgentMagicLink(client, 'agent@example.com', 'https://attacker.example/callback')).ok, false);
  assert.equal((await requestAgentMagicLink(client, 'agent@example.com', 'https://attacker.example/callback')).cooldown, false);
  assert.equal((await requestAgentMagicLink(client, 'agent@example.com', 'homeofferflow-agent://auth.evil/callback')).ok, false);
  assert.equal((await requestAgentMagicLink(client, 'agent@example.com', 'homeofferflow-agent://auth/callback.evil')).ok, false);
  assert.equal((await requestAgentMagicLink(client, 'agent@example.com', 'homeofferflow-agent://auth/callback?next=https://attacker.example')).ok, false);
  assert.equal((await requestAgentMagicLink(client, 'agent@example.com', 'homeofferflow-agent://user@auth/callback')).ok, false);
  assert.equal(requests, 0);
});

test('keeps provider errors and unclassified failures neutral', async () => {
  const redirect = 'homeofferflow-agent://auth/callback';
  const success = await requestAgentMagicLink({ auth: { async signInWithOtp() { return { error: null }; } } }, 'agent@example.com', redirect);
  const providerFailure = await requestAgentMagicLink({ auth: { async signInWithOtp() { return { error: new Error('secret provider response') }; } } }, 'agent@example.com', redirect);
  const unclassifiedFailure = await requestAgentMagicLink({ auth: { async signInWithOtp() { throw new Error('unclassified failure'); } } }, 'agent@example.com', redirect);
  assert.equal(success.ok, true);
  assert.equal(success.cooldown, true);
  assert.equal(providerFailure.ok, true);
  assert.equal(providerFailure.cooldown, true);
  assert.equal(unclassifiedFailure.ok, true);
  assert.equal(unclassifiedFailure.cooldown, true);
  assert.equal(success.message, providerFailure.message);
  assert.equal(success.message, unclassifiedFailure.message);
  assert.equal(success.message, GENERIC_SIGN_IN_RESPONSE);
  assert.doesNotMatch(success.message, /secret provider response|unclassified failure/);
});

test('reports an unconfirmed sign-in request for status-0 Auth transport failures only', async () => {
  const redirect = AGENT_AUTH_CALLBACK_URL;
  const thrown = await requestAgentMagicLink({ auth: { async signInWithOtp() { throw new AuthRetryableFetchError('offline details', 0); } } }, 'agent@example.com', redirect);
  const returned = await requestAgentMagicLink({ auth: { async signInWithOtp() { return { error: new AuthRetryableFetchError('offline details', 0) }; } } }, 'agent@example.com', redirect);
  const serverFailure = await requestAgentMagicLink({ auth: { async signInWithOtp() { return { error: new AuthRetryableFetchError('private server detail', 503) }; } } }, 'agent@example.com', redirect);
  for (const result of [thrown, returned]) {
    assert.equal(result.ok, false);
    assert.equal(result.cooldown, true, 'an unconfirmed request may already have reached Auth');
    assert.equal(result.message, SIGN_IN_REQUEST_UNCONFIRMED_RESPONSE);
    assert.doesNotMatch(result.message, /offline details|agent@example\.com/);
  }
  assert.equal(serverFailure.ok, true);
  assert.equal(serverFailure.cooldown, true);
  assert.equal(serverFailure.message, GENERIC_SIGN_IN_RESPONSE);
  assert.doesNotMatch(serverFailure.message, /private server detail/);
});

test('bounds a stalled magic-link request and returns unconfirmed-delivery guidance', async () => {
  const result = await requestAgentMagicLink({ auth: {
    async signInWithOtp() { return new Promise(() => {}); }
  } }, 'agent@example.com', AGENT_AUTH_CALLBACK_URL, { timeoutMs: 5 });
  assert.deepEqual(result, { ok: false, cooldown: true, message: SIGN_IN_REQUEST_UNCONFIRMED_RESPONSE });
  assert.doesNotMatch(result.message, /was sent|was not sent/i);
});

test('exchanges only app callback links with a PKCE code', async () => {
  const calls = [];
  const client = { auth: { async exchangeCodeForSession(code) { calls.push(code); return { error: null }; } } };
  const result = await completeAgentMagicLink(client, 'homeofferflow-agent://auth/callback?code=one-time-code');
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(calls, ['one-time-code']);
});

test('returns safe recovery feedback when exchanging a valid callback throws', async () => {
  const result = await completeAgentMagicLink({ auth: {
    async exchangeCodeForSession() { throw new Error('network unavailable'); }
  } }, 'homeofferflow-agent://auth/callback?code=one-time-code');
  assert.equal(result.ok, false);
  assert.match(result.message, /sign-in link expired or could not be confirmed/);
  assert.doesNotMatch(result.message, /network unavailable/);
});

test('bounds a stalled PKCE callback exchange so app bootstrap can recover', async () => {
  const result = await completeAgentMagicLink({ auth: {
    async exchangeCodeForSession() { return new Promise(() => {}); }
  } }, 'homeofferflow-agent://auth/callback?code=one-time-code', { timeoutMs: 5 });
  assert.equal(result.ok, false);
  assert.match(result.message, /sign-in link expired or could not be confirmed/);
  assert.doesNotMatch(result.message, /request took too long|auth_callback_timeout/);
});

test('ignores unrelated links and rejects expired or incomplete app links', async () => {
  let calls = 0;
  const client = { auth: { async exchangeCodeForSession() { calls += 1; return { error: null }; } } };
  assert.deepEqual(await completeAgentMagicLink(client, 'https://homeofferflow.com/'), { ok: false, ignored: true });
  assert.equal((await completeAgentMagicLink(client, 'homeofferflow-agent://auth/callback?error=access_denied')).ok, false);
  assert.equal((await completeAgentMagicLink(client, 'homeofferflow-agent://auth/callback')).ok, false);
  assert.equal(calls, 0);
});
