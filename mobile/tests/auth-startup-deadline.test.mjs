import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { AUTH_STARTUP_FALLBACK_MS, scheduleAuthStartupFallback } from '../src/auth/auth-startup-deadline.mjs';
import { createAuthSessionRestoreGate } from '../src/auth/session-restore-gate.mjs';

const appPath = fileURLToPath(new URL('../App.jsx', import.meta.url));
const appSource = await readFile(appPath, 'utf8');

test('startup fallback reveals sign-in after one bounded wait and can be canceled', () => {
  const timers = [];
  const cleared = [];
  let fired = 0;
  const cancel = scheduleAuthStartupFallback(() => { fired += 1; }, {
    timeoutMs: 25,
    setTimeoutImpl: (callback, delay) => { timers.push({ callback, delay }); return timers.length; },
    clearTimeoutImpl: timer => cleared.push(timer)
  });
  assert.equal(timers[0].delay, 25);
  timers[0].callback();
  timers[0].callback();
  assert.equal(fired, 1);
  cancel();
  assert.deepEqual(cleared, [], 'a fired timer needs no second cleanup');

  let canceledFallback = 0;
  const cancelBeforeTimeout = scheduleAuthStartupFallback(() => { canceledFallback += 1; }, {
    setTimeoutImpl: callback => { timers.push({ callback }); return 99; },
    clearTimeoutImpl: timer => cleared.push(timer)
  });
  cancelBeforeTimeout();
  timers.at(-1).callback();
  assert.equal(canceledFallback, 0);
  assert.ok(cleared.includes(99));
  assert.equal(AUTH_STARTUP_FALLBACK_MS, 15_000);
});

test('startup restores the saved session independently of initial-link lookup', () => {
  const start = appSource.indexOf('const cancelAuthStartupFallback = scheduleAuthStartupFallback');
  const initialLinkTask = appSource.indexOf('void (async () => {', start);
  const sessionTask = appSource.indexOf('void (async () => {', initialLinkTask + 1);
  const linkLookup = appSource.indexOf('Linking.getInitialURL()', initialLinkTask);
  const linkFailure = appSource.indexOf("We couldn’t check for a sign-in link", initialLinkTask);
  const sessionRead = appSource.indexOf('supabase.auth.getSession()', sessionTask);
  const startupReady = appSource.indexOf('setAuthReady(true)', sessionRead);
  assert.ok(start >= 0);
  assert.ok(linkLookup > initialLinkTask && linkLookup < sessionTask);
  assert.ok(sessionTask > linkFailure, 'session restore starts in a separate task after link handling is set up');
  assert.ok(sessionRead > sessionTask, 'saved-session lookup runs independently');
  const linkTask = appSource.slice(initialLinkTask, sessionTask);
  const sessionTaskSource = appSource.slice(sessionTask, appSource.indexOf('return () => {', sessionTask));
  assert.doesNotMatch(linkTask, /setAuthReady\(true\)/, 'a pending OS link lookup does not hold the startup screen');
  assert.match(sessionTaskSource, /finally\s*\{\s*cancelAuthStartupFallback\(\);\s*if\s*\(active\)\s*setAuthReady\(true\)/);
  assert.ok(startupReady > sessionRead);
  const authListenerStart = appSource.indexOf('supabase.auth.onAuthStateChange', start);
  const authListenerEnd = appSource.indexOf('const handleUrl', authListenerStart);
  assert.match(appSource.slice(authListenerStart, authListenerEnd), /if\s*\(nextSession\)\s*\{\s*cancelAuthStartupFallback\(\);\s*setAuthReady\(true\);/);
  assert.match(appSource, /Secure sign-in is taking longer than expected/);
  assert.match(appSource, /cancelAuthStartupFallback\(\);\s*authSubscription\.unsubscribe\(\)/);
});

test('a newer sign-in event prevents a delayed session read from replacing it', () => {
  const gate = createAuthSessionRestoreGate();
  const restoreSnapshot = gate.snapshot();
  gate.observe('INITIAL_SESSION');
  assert.equal(gate.isCurrent(restoreSnapshot), true, 'the initial Auth notification does not supersede the explicit restore');
  gate.observe('SIGNED_IN');
  assert.equal(gate.isCurrent(restoreSnapshot), false);
  assert.match(appSource, /authSessionRestoreGate\.observe\(event\)/);
  assert.match(appSource, /authSessionRestoreGate\.isCurrent\(sessionRestoreSnapshot\)[\s\S]*?setSession\(data\.session\)/);
});

test('a newer sign-out event prevents a delayed session read from signing the app back in', () => {
  const gate = createAuthSessionRestoreGate();
  const restoreSnapshot = gate.snapshot();
  gate.observe('SIGNED_OUT');
  assert.equal(gate.isCurrent(restoreSnapshot), false);
  assert.match(appSource, /catch\s*\{\s*if\s*\(active\s*&&\s*authSessionRestoreGate\.isCurrent\(sessionRestoreSnapshot\)\)/);
});
