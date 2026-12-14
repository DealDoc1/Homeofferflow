import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { requestOfferDraftClose } from '../src/data/draft-close-confirmation.mjs';

const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');
const editor = appSource.slice(
  appSource.indexOf('function OfferDraftEditor('),
  appSource.indexOf('function WorkspaceScreen(')
);

function setup(overrides = {}) {
  const calls = [];
  const Alert = { alert: (...args) => calls.push(args) };
  const options = {
    Alert,
    onClose: () => calls.push('close'),
    onRefresh: () => calls.push('refresh'),
    busy: false,
    saved: false,
    saveUnconfirmed: false,
    initialBuyerName: '',
    buyerName: '',
    initialCoBuyerName: '',
    coBuyerName: '',
    initialOfferPrice: '',
    offerPrice: '',
    ...overrides
  };
  return { calls, options };
}

test('closes an untouched draft without interrupting the agent', () => {
  const { calls, options } = setup();
  assert.equal(requestOfferDraftClose(options), 'closed');
  assert.deepEqual(calls, ['close']);
});

test('confirms discard when buyer or price changes, and keeps editing by default', () => {
  const { calls, options } = setup({ buyerName: 'Jordan Buyer' });
  assert.equal(requestOfferDraftClose(options), 'confirmation-required');
  assert.equal(calls[0][0], 'Discard unsaved changes?');
  assert.deepEqual(calls[0][2].map(({ text, style }) => ({ text, style })), [
    { text: 'Keep editing', style: 'cancel' },
    { text: 'Discard changes', style: 'destructive' }
  ]);
  calls[0][2][0].onPress?.();
  assert.equal(calls.includes('close'), false);
  calls[0][2][1].onPress();
  assert.equal(calls.includes('close'), true);
});

test('confirms discard when only the optional co-buyer changes', () => {
  const { calls, options } = setup({ coBuyerName: 'Second Buyer' });
  assert.equal(requestOfferDraftClose(options), 'confirmation-required');
  assert.equal(calls[0][0], 'Discard unsaved changes?');
});

test('treats edits reverted to their original values as unchanged', () => {
  const { calls, options } = setup({
    initialBuyerName: 'Jordan Buyer', buyerName: ' Jordan Buyer ',
    initialCoBuyerName: 'Second Buyer', coBuyerName: ' Second Buyer ',
    initialOfferPrice: '425,000', offerPrice: '425000'
  });
  assert.equal(requestOfferDraftClose(options), 'closed');
  assert.deepEqual(calls, ['close']);
});

test('confirms discard when malformed price punctuation disguises a changed value', () => {
  const { calls, options } = setup({ initialOfferPrice: '1234', offerPrice: '1,2,34' });
  assert.equal(requestOfferDraftClose(options), 'confirmation-required');
  assert.equal(calls[0][0], 'Discard unsaved changes?');
});

test('treats valid currency formatting changes as the same saved amount', () => {
  const { calls, options } = setup({ initialOfferPrice: '425,000.00', offerPrice: '$425000' });
  assert.equal(requestOfferDraftClose(options), 'closed');
  assert.deepEqual(calls, ['close']);
});

test('confirms discard when an existing blank price is changed to zero', () => {
  const { calls, options } = setup({ initialOfferPrice: '', offerPrice: '0' });
  assert.equal(requestOfferDraftClose(options), 'confirmation-required');
  assert.equal(calls[0][0], 'Discard unsaved changes?');
});

test('blocks platform Back while a draft save is in flight', () => {
  const { calls, options } = setup({ busy: true, buyerName: 'Jordan Buyer' });
  assert.equal(requestOfferDraftClose(options), 'busy');
  assert.deepEqual(calls, []);
});

test('an unconfirmed save requires refresh before closing', () => {
  const { calls, options } = setup({ saveUnconfirmed: true, buyerName: 'Jordan Buyer' });
  assert.equal(requestOfferDraftClose(options), 'confirmation-required');
  assert.equal(calls[0][0], 'Check whether your draft saved');
  assert.equal(calls[0][2][0].text, 'Keep editing');
  assert.equal(calls[0][2][1].text, 'Close and refresh');
  calls[0][2][1].onPress();
  assert.deepEqual(calls.slice(1), ['close', 'refresh']);
});

test('saved drafts close directly and both cancel surfaces use the guard', () => {
  const { calls, options } = setup({ saved: true, buyerName: 'Jordan Buyer' });
  assert.equal(requestOfferDraftClose(options), 'closed');
  assert.deepEqual(calls, ['close']);
  assert.match(editor, /onRequestClose=\{requestClose\}/);
  assert.match(editor, /disabled=\{busy\} onPress=\{requestClose\}[^>]*>\s*<Text[^>]*>Cancel<\/Text>/);
});
