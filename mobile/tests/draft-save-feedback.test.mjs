import assert from 'node:assert/strict';
import test from 'node:test';
import { draftSaveAuthenticationFeedback } from '../src/data/draft-save-feedback.mjs';

test('draft authentication failures explain sign-in and preserve current form edits', () => {
  assert.equal(
    draftSaveAuthenticationFeedback({ status: 401, message: 'Please sign in again to save this draft.' }),
    'Please sign in again to save this draft. Your changes are still in this form.'
  );
  assert.match(draftSaveAuthenticationFeedback({ code: 'unauthorized' }), /sign in again/);
});

test('draft conflicts and network failures keep their dedicated recovery paths', () => {
  assert.match(draftSaveAuthenticationFeedback({ code: 'account_changed', message: 'Your account changed. Your changes are still in this form.' }), /account changed/);
  assert.equal(draftSaveAuthenticationFeedback({ status: 409, code: 'offer_draft_conflict' }), null);
  assert.equal(draftSaveAuthenticationFeedback({ status: 503 }), null);
  assert.equal(draftSaveAuthenticationFeedback(new Error('offline')), null);
});
