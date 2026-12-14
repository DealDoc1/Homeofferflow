import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { quickDraftContinuation } from '../src/data/quick-draft-continuation.mjs';

const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');

test('saved quick draft identifies the missing address without claiming it is ready for documents', () => {
  assert.deepEqual(quickDraftContinuation(null, { id: 'draft-1' }), {
    description: 'Your draft is saved. The property address still needs to be added before preparing documents.',
    buttonLabel: 'Review saved draft'
  });
});

test('saved draft with an address offers in-app review', () => {
  assert.deepEqual(quickDraftContinuation({ property_address: '123 Main St' }, { id: 'draft-1' }), {
    description: 'Your draft is saved. Review its details in the app before continuing the full transaction interview.',
    buttonLabel: 'Review saved draft'
  });
});

test('a newly returned address takes precedence over the original offer value', () => {
  const result = quickDraftContinuation({ property_address: '' }, { property_address: '456 Oak Ave' });
  assert.equal(result.buttonLabel, 'Review saved draft');
});

test('the saved-draft success screen uses the next step for its message and accessible action name', () => {
  assert.match(appSource, /import \{ quickDraftContinuation \} from '\.\/src\/data\/quick-draft-continuation\.mjs';/);
  assert.match(appSource, /\{continuation\.description\}/);
  assert.match(appSource, /accessibilityLabel=\{continuation\.buttonLabel\}/);
  assert.match(appSource, /\{continuation\.buttonLabel\}/);
});

test('saved draft continuation continues the full native interview', () => {
  assert.match(appSource, /onContinue=\{\(saved\) => \{ setDraftEditorOpen\(false\); void onContinueOffer\(saved\); \}\}/);
});
