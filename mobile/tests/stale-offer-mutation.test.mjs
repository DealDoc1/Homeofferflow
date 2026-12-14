import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { canMutateSavedOffer } from '../src/data/saved-offer-mutation-policy.mjs';

const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const offerCard = app.slice(app.indexOf('function OfferCard('), app.indexOf('function SignInScreen('));
const editor = app.slice(app.indexOf('function OfferDraftEditor('), app.indexOf('function LoadMoreOffersControl('));

test('saved-offer mutations are allowed only when the current workspace snapshot is ready', () => {
  assert.equal(canMutateSavedOffer('ready'), true);
  assert.equal(canMutateSavedOffer('initial-error'), false);
  assert.equal(canMutateSavedOffer('loading'), false);
  assert.equal(canMutateSavedOffer('unknown'), false);
  assert.equal(canMutateSavedOffer('refreshing'), false);
  assert.equal(canMutateSavedOffer('stale'), false);
  assert.equal(canMutateSavedOffer('ready', true), false);
});

test('stale and refreshing offer cards disable only actions that reuse saved terms', () => {
  assert.match(app, /const savedOfferMutationsAllowed = canMutateSavedOffer\(workspaceLoadState\)/);
  assert.match(app, /savedOfferMutationsAllowed=\{savedOfferMutationsAllowed\} \/>/);
  assert.match(offerCard, /disabled=\{!savedOfferMutationsAllowed\} onPress=\{\(\) => onEditDraft\(offer\)\}/);
  assert.match(offerCard, /disabled=\{!savedOfferMutationsAllowed \|\| reusingTerms\} onPress=\{reuseSavedTerms\}/);
  assert.match(offerCard, /disabled=\{!savedOfferMutationsAllowed \|\| confirmingDuplicate\} onPress=\{confirmDuplicateOffer\}/);
  assert.match(offerCard, /disabled=\{openingOffer\|\|timelineAction.opening\} onPress=\{openSavedOffer\}/);
  assert.match(app, /Editing, copying, or reusing saved offer details is paused until refresh succeeds/);
  assert.match(app, /Editing, copying, or reusing saved offer details is paused until refresh completes/);
});

test('an open saved-draft editor blocks stale edits and saves after workspace refresh fails', () => {
  assert.match(app, /const \[draftEditorSnapshotInvalidated, setDraftEditorSnapshotInvalidated\] = useState\(false\)/);
  assert.match(app, /if \(draftEditorOpen && draftEditorOffer\?\.id && workspaceLoadState !== 'ready'\) \{\s*setDraftEditorSnapshotInvalidated\(true\)/);
  assert.match(app, /const draftEditorMutationsAllowed = !draftEditorOffer\?\.id \|\| canMutateSavedOffer\(workspaceLoadState, draftEditorSnapshotInvalidated\)/);
  assert.match(app, /savedOfferMutationsAllowed=\{draftEditorMutationsAllowed\} \/>/);
  assert.match(editor, /if \(offer\?\.id && !savedOfferMutationsAllowed\) return/);
  assert.match(editor, /const draftFieldsDisabled = busy \|\| saveUnconfirmed \|\| \(!!offer\?\.id && !savedOfferMutationsAllowed\);/);
  assert.equal((editor.match(/editable=\{!draftFieldsDisabled\}/g) || []).length, 3);
  assert.match(editor, /disabled=\{busy \|\| \(!!offer\?\.id && !savedOfferMutationsAllowed\)\}/);
  assert.match(editor, /Reopen latest draft before saving/);
  assert.match(editor, /This saved draft may be out of date\. Close this editor, refresh offers, then reopen the latest draft before editing\.<\/Text>/);
  assert.match(app, /draftEditorNotice: \{ color: colors\.blue, backgroundColor: colors\.paleBlue/);
});
