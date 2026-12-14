import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { describeSigningRefreshResult } from '../src/data/signing-refresh-message.mjs';

test('the workspace forwards signing counts from its refresh to the card message', async () => {
  const source = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('  const refreshOfferStatus = async (offer)');
  const end = source.indexOf('  };', start) + '  };'.length;
  assert.ok(start >= 0 && end > start);
  const response = { status: 'Partially Signed', signerProgress: { completed: 1, total: 2 } };
  let updated = false;
  const refresh = runInNewContext(source.slice(start, end) + 'refreshOfferStatus', {
    onRefreshStatus: async () => response,
    setOlderOfferSearch: update => update({offers: []}),
    updateOfferSearchMatch: (current, id, result) => {
      assert.equal(id, 'draft-id');
      assert.equal(result, response);
      updated = true;
      return current;
    },
  });
  const result = await refresh({id: 'draft-id'});
  assert.equal(updated, true);
  assert.match(describeSigningRefreshResult(result), /1 of 2 signers complete/);
});

test('describes normalized status and privacy-safe signer progress', () => {
  const checkedAt = new Date(2026, 0, 1, 8, 5);
  const checkedTime = checkedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  assert.equal(describeSigningRefreshResult({
    status: 'Partially Signed', emailDeliveryBounced: false, signerProgress: { completed: 1, total: 2 }
  }, checkedAt), `Current status: Partially Signed. 1 of 2 signers complete. Status check completed at ${checkedTime}.`);
  assert.equal(describeSigningRefreshResult({
    status: 'Buyer Signatures Complete', signerProgress: { completed: 1, total: 1 }
  }, checkedAt), `Current status: Buyer Signatures Complete. 1 of 1 signer complete. Status check completed at ${checkedTime}.`);
});

test('uses status-only copy for legacy or unusable progress responses', () => {
  assert.equal(describeSigningRefreshResult('Viewed', new Date('invalid')), 'Current status: Viewed.');
  assert.equal(describeSigningRefreshResult({ status: 'Viewed', signerProgress: { completed: 4, total: 2 } }, new Date('invalid')), 'Current status: Viewed.');
  assert.equal(describeSigningRefreshResult({}, new Date('invalid')), 'Signing status checked.');
  const checkedAt = new Date(2026, 0, 1, 8, 5);
  const checkedTime = checkedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  assert.equal(describeSigningRefreshResult({}, checkedAt), `Signing status check completed at ${checkedTime}.`);
});
