import assert from 'node:assert/strict';
import test from 'node:test';
import { describeOfferForAccessibility } from '../src/data/offer-accessibility-context.mjs';

test('offer action context distinguishes buyers when an address repeats', () => {
  assert.equal(
    describeOfferForAccessibility({ buyer_name: 'Alex Agent', buyer2_name: 'Jordan Buyer' }, '52 Main St'),
    '52 Main St for Alex Agent and Jordan Buyer'
  );
});

test('offer action context falls back to the property when buyer names are unavailable', () => {
  assert.equal(describeOfferForAccessibility({ buyer_name: '  ' }, '52 Main St'), '52 Main St');
  assert.equal(describeOfferForAccessibility({}, ''), 'this property');
});

test('offer action context compacts whitespace and bounds long buyer names', () => {
  const longBuyerName = 'A'.repeat(60);
  const context = describeOfferForAccessibility({ buyer_name: '  Alex   Agent  ', buyer2_name: longBuyerName }, '52 Main St');
  assert.equal(context, `52 Main St for Alex Agent and ${'A'.repeat(47)}…`);
});

test('offer action context normalizes and bounds an unusually long property label', () => {
  const context = describeOfferForAccessibility({}, `  ${'123 Very Long Road '.repeat(8)} `);
  assert.equal(Array.from(context).length, 80);
  assert.equal(context.endsWith('…'), true);
  assert.equal(context.includes('  '), false);
});
