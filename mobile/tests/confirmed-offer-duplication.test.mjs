import assert from 'node:assert/strict';
import test from 'node:test';
import { runConfirmedOfferDuplication } from '../src/data/confirmed-offer-duplication.mjs';

function createHarness(overrides = {}) {
  let confirmation;
  let copyCalls = 0;
  let failureCalls = 0;
  const result = runConfirmedOfferDuplication({
    showConfirmation: (handlers) => { confirmation = handlers; },
    createCopy: async () => { copyCalls += 1; },
    onFailure: () => { failureCalls += 1; },
    ...overrides
  });
  return { result, confirmation: () => confirmation, copyCalls: () => copyCalls, failureCalls: () => failureCalls };
}

test('canceling or dismissing the confirmation releases without creating a copy', async () => {
  const canceled = createHarness();
  canceled.confirmation().onCancel();
  canceled.confirmation().onDismiss();
  assert.equal(await canceled.result, false);
  assert.equal(canceled.copyCalls(), 0);

  const dismissed = createHarness();
  dismissed.confirmation().onDismiss();
  assert.equal(await dismissed.result, false);
  assert.equal(dismissed.copyCalls(), 0);
});

test('confirming once waits for one handoff even if confirmation callbacks repeat', async () => {
  let completeCopy;
  let copyCalls = 0;
  const harness = createHarness({ createCopy: () => {
    copyCalls += 1;
    return new Promise((resolve) => { completeCopy = resolve; });
  } });
  let settled = false;
  void harness.result.then(() => { settled = true; });
  harness.confirmation().onConfirm();
  harness.confirmation().onConfirm();
  harness.confirmation().onDismiss();
  await Promise.resolve();
  assert.equal(settled, false);
  assert.equal(copyCalls, 1);
  completeCopy();
  assert.equal(await harness.result, true);
});

test('failed handoff reports recovery and releases the confirmation lock', async () => {
  const harness = createHarness({ createCopy: async () => { throw new Error('offline'); } });
  harness.confirmation().onConfirm();
  assert.equal(await harness.result, false);
  assert.equal(harness.failureCalls(), 1);
});

test('the native duplicate action uses the tested confirmation workflow', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
  assert.match(app, /duplicateOffer = useCallback\(async \(offer\) =>/);
  assert.match(app, /showConfirmation: \(\{ onCancel, onConfirm, onDismiss \}\) => Alert\.alert\(/);
  assert.match(app, /copied = await nativeOfferDuplicator\.duplicate\(/);
  assert.doesNotMatch(app, /openOfferDuplicateInWebWorkspace/);
  assert.match(app, /await openOfferReview\(\{ id: copy\.id, copiedFromOfferId: copy\.copiedFromOfferId, justCopied: true \}\)/);
});
