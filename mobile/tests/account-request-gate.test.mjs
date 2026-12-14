import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountRequestGate, createRequestCoalescer } from '../src/data/account-request-gate.mjs';

test('discards an old account request after sign-out or account switch', () => {
  const gate = createAccountRequestGate();
  gate.setUser('account-a');
  const request = gate.begin('account-a');
  assert.equal(gate.isCurrent(request), true);
  assert.equal(gate.isUserCurrent('account-a'), true);

  gate.setUser(null);
  assert.equal(gate.isCurrent(request), false);
  assert.equal(gate.isUserCurrent('account-a'), false);
  gate.setUser('account-b');
  assert.equal(gate.isCurrent(request), false);
});

test('only the latest refresh for the same account can update the view', () => {
  const gate = createAccountRequestGate();
  gate.setUser('account-a');
  const first = gate.begin('account-a');
  const second = gate.begin('account-a');
  assert.equal(gate.isCurrent(first), false);
  assert.equal(gate.isCurrent(second), true);
});

test('coalesces overlapping workspace reads with the same account and scope', async () => {
  const coalescer = createRequestCoalescer();
  let calls = 0;
  let finish;
  const action = () => {
    calls += 1;
    return new Promise((resolve) => { finish = resolve; });
  };

  const first = coalescer.run('account-a:workspace', action);
  const second = coalescer.run('account-a:workspace', action);
  assert.equal(second, first);
  await Promise.resolve();
  assert.equal(calls, 1);
  finish('loaded');
  assert.equal(await first, 'loaded');

  assert.equal(await coalescer.run('account-a:workspace', async () => 'refreshed'), 'refreshed');
});

test('exposes only the pending request for a scope and clears it after settlement', async () => {
  const coalescer = createRequestCoalescer();
  let finish;
  const request = coalescer.run('account-a:workspace', () => new Promise((resolve) => { finish = resolve; }));

  assert.equal(coalescer.get('account-a:workspace'), request);
  assert.equal(coalescer.get('account-a:profile'), null);
  await Promise.resolve();
  finish('loaded');
  await request;
  assert.equal(coalescer.get('account-a:workspace'), null);

  const stale = coalescer.run('account-a:workspace', () => new Promise(() => {}));
  coalescer.clear();
  assert.equal(coalescer.get('account-a:workspace'), null);
  void stale;
});

test('separates read scopes and permits a fresh account read after clearing', async () => {
  const coalescer = createRequestCoalescer();
  let finishOld;
  const oldRequest = coalescer.run('account-a:workspace', () => new Promise((resolve) => { finishOld = resolve; }));
  const profileRequest = coalescer.run('account-a:profile', async () => 'profile');
  assert.equal(await profileRequest, 'profile');

  coalescer.clear();
  let finishFresh;
  const freshRequest = coalescer.run('account-a:workspace', () => new Promise((resolve) => { finishFresh = resolve; }));
  await Promise.resolve();
  finishOld('old');
  await oldRequest;
  assert.equal(coalescer.run('account-a:workspace', async () => 'duplicate'), freshRequest);
  finishFresh('fresh');
  assert.equal(await freshRequest, 'fresh');
});
