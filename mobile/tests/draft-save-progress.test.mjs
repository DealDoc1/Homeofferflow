import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');
const editor = appSource.slice(
  appSource.indexOf('function OfferDraftEditor('),
  appSource.indexOf('function WorkspaceScreen(')
);

test('native draft saves expose visible and accessible progress while preventing duplicate taps', () => {
  assert.match(appSource, /import \{ runSingleFlightAction \} from '\.\/src\/data\/single-flight-action\.mjs'/);
  assert.match(editor, /const saveInFlightRef = useRef\(false\)/);
  assert.match(editor, /const save = \(\) => runSingleFlightAction\(saveInFlightRef, async \(\) => \{/);
  assert.match(editor, /busy: busy \|\| saveInFlightRef\.current/);
  assert.match(editor, /accessibilityLabel=\{busy \? 'Saving draft' : offer\?\.id && !savedOfferMutationsAllowed \? 'Reopen latest draft before saving' : 'Save draft'\}/);
  assert.match(editor, /accessibilityState=\{\{ disabled: busy \|\| \(!!offer\?\.id && !savedOfferMutationsAllowed\), busy \}\} disabled=\{busy \|\| \(!!offer\?\.id && !savedOfferMutationsAllowed\)\}/);
  assert.match(editor, /<Text style=\{styles\.primaryButtonText\}>Saving draft…<\/Text>/);
  assert.match(editor, /busy \? \([\s\S]*?<ActivityIndicator color=\{colors\.accentText\} \/>[\s\S]*?Saving draft…/);
});

test('native draft fields are disabled and announced while a save is pending', () => {
  assert.match(editor, /const draftFieldsDisabled = busy \|\| saveUnconfirmed \|\| \(!!offer\?\.id && !savedOfferMutationsAllowed\);/);
  assert.match(editor, /<TextInput accessibilityLabel="Buyer name" accessibilityState=\{\{ disabled: draftFieldsDisabled \}\}[^>]*editable=\{!draftFieldsDisabled\}/);
  assert.match(editor, /<TextInput ref=\{coBuyerInputRef\} accessibilityLabel="Co-buyer name, optional" accessibilityState=\{\{ disabled: draftFieldsDisabled \}\}[^>]*editable=\{!draftFieldsDisabled\}/);
  assert.match(editor, /<TextInput ref=\{offerPriceInputRef\} accessibilityLabel="Offer price in US dollars, optional" accessibilityState=\{\{ disabled: draftFieldsDisabled \}\} editable=\{!draftFieldsDisabled\}/);
});

test('an unconfirmed new draft can retry the same save or refresh to inspect offers', () => {
  assert.match(editor, /setSaveUnconfirmed\(true\)/);
  assert.match(editor, /We couldn’t confirm whether this draft saved\. You can retry this same save, or close and refresh offers to check whether it arrived\./);
  assert.match(editor, /createRequestIdRef\.current = createDraftRequestId\(\)/);
  assert.match(editor, /!offer\?\.id && !saveRetryBlocked[\s\S]*?onPress=\{save\}[\s\S]*?Retry save/);
  assert.match(editor, /saveUnconfirmed \? \([\s\S]*?onCancel\(\); onRefresh\(\);[\s\S]*?Close and refresh offers/);
  assert.match(editor, /editable=\{!draftFieldsDisabled\}/);
});

test('an idempotency conflict cannot be blindly retried', () => {
  assert.match(editor, /cause\?\.code === 'draft_request_conflict'[\s\S]*?setSaveRetryBlocked\(true\)/);
  assert.match(editor, /!offer\?\.id && !saveRetryBlocked/);
  assert.match(editor, /setError\(offer\?\.id[\s\S]*?Close and refresh your offers to check for it before trying again/);
});
