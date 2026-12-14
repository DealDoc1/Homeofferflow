import assert from 'node:assert/strict';
import test from 'node:test';
import { runSingleFlightAction } from '../src/data/single-flight-action.mjs';

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

test('overlapping draft saves run once and unlock after completion', async () => {
  const lock = { current: false };
  const pending = deferred();
  let calls = 0;
  const first = runSingleFlightAction(lock, async () => {
    calls += 1;
    return pending.promise;
  });
  const duplicate = await runSingleFlightAction(lock, async () => {
    calls += 1;
    return 'duplicate';
  });

  assert.equal(duplicate, undefined);
  assert.equal(calls, 1);
  assert.equal(lock.current, true);
  pending.resolve('saved');
  assert.equal(await first, 'saved');
  assert.equal(lock.current, false);
  assert.equal(await runSingleFlightAction(lock, async () => 'next save'), 'next save');
});

test('a failed draft save releases its single-flight lock for retry', async () => {
  const lock = { current: false };
  await assert.rejects(runSingleFlightAction(lock, async () => { throw new Error('offline'); }), /offline/);
  assert.equal(lock.current, false);
  assert.equal(await runSingleFlightAction(lock, async () => 'saved on retry'), 'saved on retry');
});
