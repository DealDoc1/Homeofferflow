import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const profileStart = app.indexOf('function ProfileScreen(');
const profileEnd = app.indexOf('function OfferDraftEditor(', profileStart);
const profile = app.slice(profileStart, profileEnd);
const signInStart = app.indexOf('function SignInScreen(');
const signInEnd = app.indexOf('function SampleWorkspaceScreen(', signInStart);
const signIn = app.slice(signInStart, signInEnd);

test('signed-in Profile exposes a clear account deletion request action', () => {
  assert.match(profile, /accessibilityLabel=\{requestingAccountDeletion \? 'Opening account deletion request email' : 'Request account deletion'\}/);
  assert.match(profile, /To request account deletion, open a prepared email and review it before sending/);
  assert.match(profile, /onRequestAccountDeletion\(workspace\.account\.email\)/);
  assert.match(profile, /if \(accountDeletionOpenLockRef\.current\) return/);
  assert.match(profile, /accountDeletionOpenLockRef\.current = true/);
  assert.match(app, /onRequestAccountDeletion=\{openAccountDeletionRequestEmail\}/);
});

test('account deletion action is an email draft and does not claim to delete immediately', () => {
  assert.match(profile, /Review and send it yourself; this does not delete your account automatically/);
  assert.match(profile, /Email support@homeofferflow\.com with the subject “Privacy Request”/);
  assert.doesNotMatch(profile, /deleteAccount\(|supabase\.auth\.admin\.deleteUser/);
});

test('signed-out users can request deletion using the account email entered on the sign-in screen', () => {
  assert.match(signIn, /accessibilityLabel=\{accountDeletionRequestBusy \? 'Opening account deletion request email' : 'Request account deletion'\}/);
  assert.match(signIn, /Enter the email address associated with your HomeOfferFlow account above/);
  assert.match(signIn, /onRequestAccountDeletion\(email\.trim\(\)\)/);
  assert.match(signIn, /accountDeletionEmailInputRef\.current\?\.focus\(\)/);
  assert.match(app, /onRequestAccountDeletion=\{openAccountDeletionRequestEmail\} \/>/);
});

test('signed-out deletion request explains the draft requires the user to send it', () => {
  assert.match(signIn, /Review and send it yourself; this does not delete your account automatically/);
  assert.match(signIn, /Email support@homeofferflow\.com with the subject “Privacy Request”/);
});
