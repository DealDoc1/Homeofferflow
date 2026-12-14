import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { runSessionAction, SESSION_ACTION_UNCONFIRMED_MESSAGE, signOutEverywhere, signOutThisDevice } from '../src/auth/session-actions.mjs';

const appSource = fs.readFileSync(path.join(import.meta.dirname, '..', 'App.jsx'), 'utf8');

function authRecorder(result = { error: null }) {
  const calls = [];
  return { calls, auth: { signOut: async (options) => { calls.push(options); return result; } } };
}

test('current-device sign out leaves other sessions alone', async () => {
  const { auth, calls } = authRecorder();
  await signOutThisDevice(auth);
  assert.deepEqual(calls, [{ scope: 'local' }]);
});

test('global sign out explicitly revokes refresh sessions across devices', async () => {
  const { auth, calls } = authRecorder();
  await signOutEverywhere(auth);
  assert.deepEqual(calls, [{ scope: 'global' }]);
});

test('returns auth errors to the UI for customer-safe recovery', async () => {
  const failure = { error: new Error('network unavailable') };
  const { auth } = authRecorder(failure);
  assert.equal(await signOutEverywhere(auth), failure);
});

test('overlapping sign-out actions are suppressed and the UI busy state always recovers', async () => {
  let resolveSignOut;
  const pending = new Promise(resolve => { resolveSignOut = resolve; });
  const states = [];
  const lock = { current: false };
  let calls = 0;
  const first = runSessionAction(lock, busy => states.push(busy), async () => {
    calls += 1;
    return pending;
  });
  assert.equal(await runSessionAction(lock, busy => states.push(busy), async () => { calls += 1; }), undefined);
  assert.equal(calls, 1);
  assert.equal(lock.current, true);
  assert.deepEqual(states, [true]);

  resolveSignOut('signed out');
  assert.equal(await first, 'signed out');
  assert.equal(lock.current, false);
  assert.deepEqual(states, [true, false]);
  assert.equal(await runSessionAction(lock, busy => states.push(busy), async () => 'retry'), 'retry');
  assert.deepEqual(states, [true, false, true, false]);
});

test('failed sign-out actions release the guard and announce the end of progress', async () => {
  const states = [];
  const lock = { current: false };
  await assert.rejects(runSessionAction(lock, busy => states.push(busy), async () => {
    throw new Error('offline');
  }), /offline/);
  assert.equal(lock.current, false);
  assert.deepEqual(states, [true, false]);
});

test('stalled sign-out reports uncertainty, clears progress, and keeps its operation guard', async () => {
  let finish;
  const lock = { current: false };
  const states = [];
  let calls = 0;
  const action = runSessionAction(lock, busy => states.push(busy), () => {
    calls++;
    return new Promise(resolve => { finish = resolve; });
  }, { timeoutMs: 5 });
  let watchdog;
  const outcome = await Promise.race([
    action.then(() => 'confirmed', error => error.code),
    new Promise(resolve => { watchdog = setTimeout(() => resolve('still busy'), 100); })
  ]);
  clearTimeout(watchdog);
  try {
    assert.equal(outcome, 'session_action_unconfirmed');
    assert.deepEqual(states, [true, false]);
    assert.equal(lock.current, true);
    assert.equal(await runSessionAction(lock, () => {}, () => { calls++; }), undefined);
    assert.equal(calls, 1);
  } finally { finish('late sign-out'); await action.catch(() => {}); }
  await Promise.resolve();
  assert.equal(lock.current, false);
  assert.deepEqual(states, [true, false]);
  assert.equal(await runSessionAction(lock, () => {}, () => 'next'), 'next');
});

test('late sign-out rejection releases the guard without a second UI update', async () => {
  let fail;
  const lock = { current: false };
  const states = [];
  await assert.rejects(runSessionAction(lock, busy => states.push(busy),
    () => new Promise((resolve, reject) => { fail = reject; }), { timeoutMs: 5 }),
    error => error.code === 'session_action_unconfirmed');
  fail(new Error('late failure'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(lock.current, false);
  assert.deepEqual(states, [true, false]);
});

test('actual local/global UI handlers announce uncertainty and refuse another pending sign-out', async () => {
  const handlers = appSource.slice(appSource.indexOf('  const signOut = async () => {'),
    appSource.indexOf('  const iabsOptions = useCallback('));
  for (const scope of ['local', 'global']) {
    const alerts = [];
    const busy = [];
    const kinds = [];
    const lock = { current: false };
    let finish;
    let calls = 0;
    const bindings = {
      sessionActionLockRef: lock, setSessionActionBusy: value => busy.push(value),
      setSessionActionKind: value => kinds.push(value), setAuthMessage: () => {},
      supabase: { auth: { signOut: async options => {
        calls++;
        assert.equal(options.scope, scope);
        return new Promise(resolve => { finish = resolve; });
      } } },
      Alert: { alert: (...args) => alerts.push(args) },
      runSessionAction: (guard, setBusy, action) => runSessionAction(guard, setBusy, action, { timeoutMs: 5 }),
      signOutThisDevice, signOutEverywhere, SESSION_ACTION_UNCONFIRMED_MESSAGE
    };
    const ui = new Function('bindings', `const {${Object.keys(bindings).join(',')}} = bindings; ${handlers}; return {signOut, revokeSessions};`)(bindings);
    const activate = async () => {
      if (scope === 'local') return ui.signOut();
      ui.revokeSessions();
      return alerts.at(-1)[2].find(button => button.style === 'destructive').onPress();
    };
    await activate();
    assert.equal(alerts.at(-1)[1], SESSION_ACTION_UNCONFIRMED_MESSAGE);
    assert.deepEqual(busy, [true, false]);
    assert.equal(kinds.at(-1), '');
    assert.equal(lock.current, true);
    await activate();
    assert.equal(alerts.at(-1)[0], 'Sign-out still pending');
    assert.equal(calls, 1);
    finish({ error: null });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(lock.current, false);
  }
});

test('invalid deadlines cannot start a sign-out or set progress', async () => {
  for (const timeoutMs of [0, -1, Infinity, NaN]) {
    const lock = { current: false };
    await assert.rejects(runSessionAction(lock, () => assert.fail('unexpected progress'),
      () => assert.fail('unexpected sign-out'), { timeoutMs }), TypeError);
    assert.equal(lock.current, false);
  }
});

test('native sign-out controls disable and announce the active local or global action', () => {
  assert.match(appSource, /accessibilityLabel=\{sessionActionKind === 'local' \? 'Signing out of this device'/);
  assert.match(appSource, /accessibilityState=\{\{ disabled: sessionActionBusy, busy: sessionActionKind === 'local' \}\} disabled=\{sessionActionBusy\}/);
  assert.match(appSource, /accessibilityLabel=\{sessionActionKind === 'global' \? 'Signing out on all devices'/);
  assert.match(appSource, /accessibilityState=\{\{ disabled: sessionActionBusy, busy: sessionActionKind === 'global' \}\} disabled=\{sessionActionBusy\}/);
  assert.match(appSource, /accessibilityLabel=\{sessionActionBusy \? 'Signing out' : 'Sign out'\}/);
  assert.match(appSource, /accessibilityHint="Signs out of this device\. Other signed-in devices stay active\."/);
  assert.match(appSource, /<Text accessibilityLiveRegion="polite" style=\{styles\.headerSignOutText\}>\{sessionActionBusy \? 'Signing out…' : 'Sign out'\}<\/Text>/);
  assert.match(appSource, /headerSignOut: \{ minHeight: 44, borderRadius: 11, borderWidth: 1/);
});
