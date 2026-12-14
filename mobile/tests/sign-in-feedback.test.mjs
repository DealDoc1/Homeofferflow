import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const appPath = fileURLToPath(new URL('../App.jsx', import.meta.url));
const appSource = await readFile(appPath, 'utf8');
const signInScreen = appSource.slice(
  appSource.indexOf('function SignInScreen('),
  appSource.indexOf('function ProfileScreen(')
);

test('sign-in feedback clears when the email changes and input stays fixed while sending', () => {
  assert.match(signInScreen, /<KeyboardAvoidingView style=\{styles\.signInWrap\} behavior=\{Platform\.OS === 'ios' \? 'padding' : undefined\}>\s*<ScrollView/);
  assert.match(signInScreen, /contentContainerStyle=\{styles\.signInContent\}[\s\S]*?keyboardShouldPersistTaps="handled"/);
  assert.match(signInScreen, /keyboardDismissMode=\{Platform\.OS === 'ios' \? 'interactive' : 'on-drag'\}/);
  assert.match(appSource, /signInWrap: \{ flex: 1 \}/);
  assert.match(appSource, /signInContent: \{[^}]*flexGrow: 1[^}]*paddingVertical: 32/);
  assert.match(signInScreen, /editable=\{!busy\}/);
  assert.match(signInScreen, /accessibilityState=\{\{ disabled: busy \}\}/);
  assert.match(signInScreen, /accessibilityLabel=\{busy \? 'Sending sign-in link' : resendCooldownSeconds \?/);
  assert.match(signInScreen, /resendCooldownSeconds === 1 \? 'second' : 'seconds'/);
  assert.match(signInScreen, /accessibilityState=\{\{ disabled: busy \|\| resendCooldownSeconds > 0, busy \}\}/);
  assert.match(signInScreen, /<Text style=\{styles\.primaryButtonText\}>Sending…<\/Text>/);
  assert.match(signInScreen, /Try again in \$\{resendCooldownSeconds\}s/);
  assert.match(signInScreen, /busy \|\| resendCooldownSeconds > 0\) && styles\.disabled/);
  assert.match(signInScreen, /submitInFlight\.current = true/);
  assert.match(signInScreen, /const shouldCooldown = await onSubmit\(requestedEmail\)/);
  assert.match(signInScreen, /if \(shouldCooldown === true && requestedEmail\.trim\(\)\)/);
  assert.match(appSource, /return result\.cooldown === true/);
  assert.match(signInScreen, /onChangeText=\{\(value\) => \{\s*setEmail\(value\);\s*setEmailError\(''\);\s*setCooldownNow\(Date\.now\(\)\);\s*onEmailChange\(\);\s*\}\}/);
  assert.match(signInScreen, /addSignInResendCooldown\(current, requestedEmail, now\)/);
  assert.match(appSource, /onEmailChange=\{\(\) => setAuthMessage\(\{ text: '' \}\)\}/);
  assert.match(appSource, /setAuthMessage\(\{ text: GENERIC_SIGN_IN_RESPONSE \}\)/);
  assert.match(signInScreen, /accessibilityRole="link" onPress=\{onOpenPrivacyPolicy\}[^>]*>Privacy Policy<\/Text>/);
  assert.match(appSource, /function AgentOnboardingButton\(\{ onOpen \}\)/);
  assert.match(appSource, /accessibilityLabel=\{opening \? 'Opening account setup' : 'Create an agent account'\}/);
  assert.match(appSource, /accessibilityState=\{\{ disabled: opening, busy: opening \}\}/);
  assert.match(appSource, /disabled=\{opening\}/);
  assert.match(appSource, /accessibilityLiveRegion="polite" style=\{styles\.agentOnboardingText\}>\s*\{opening \? 'Opening account setup…' : 'Create an agent account'\}/);
  assert.match(appSource, /const open = \(\) => runSingleFlightAction\(openingLock, async \(\) => \{\s*setOpening\(true\);\s*try \{\s*await onOpen\(\);\s*\} finally \{\s*setOpening\(false\);/);
  assert.match(appSource, /Create your account here, verify your email, then add your agent details\./);
  assert.match(appSource, /onboardingUrl: \{ color: colors\.accent, fontWeight: '700' \}/);
  assert.match(signInScreen, /<AgentOnboardingButton onOpen=\{onOpenAgentOnboarding\} \/>/);
  assert.match(appSource, /<AgentOnboardingButton onOpen=\{onOpenAgentOnboarding\} \/>/);
  assert.match(appSource, /onOpenAgentOnboarding=\{openAgentOnboardingPage\}/);
  assert.match(appSource, /<ProfileScreen[\s\S]*?onOpenPrivacyPolicy=\{onOpenPrivacyPolicy\}/);
  assert.match(appSource, /<Pressable accessibilityRole="link" onPress=\{onOpenPrivacyPolicy\} style=\{styles\.profilePolicyLink\}>/);
});


test('dismisses the keyboard before sending a sign-in request', () => {
  const submitStart = signInScreen.indexOf('const submit = async () => {');
  const dismiss = signInScreen.indexOf('Keyboard.dismiss();', submitStart);
  const flightLock = signInScreen.indexOf('submitInFlight.current = true;', submitStart);
  const request = signInScreen.indexOf('await onSubmit(requestedEmail)', submitStart);
  assert.notEqual(submitStart, -1);
  assert.ok(dismiss > submitStart && dismiss < flightLock);
  assert.ok(flightLock < request);
  assert.match(signInScreen.slice(submitStart, dismiss), /if \(busy \|\| submitInFlight\.current \|\| resendCooldownSeconds > 0\) return/);
});

test('rejects malformed addresses in the sign-in screen before dismissing the keyboard or calling Auth', () => {
  const submitStart = signInScreen.indexOf('const submit = async () => {');
  const guard = signInScreen.indexOf('if (!isValidAgentEmail(email))', submitStart);
  const dismiss = signInScreen.indexOf('Keyboard.dismiss();', submitStart);
  const request = signInScreen.indexOf('await onSubmit(requestedEmail)', submitStart);
  assert.ok(guard > submitStart && guard < dismiss && dismiss < request);
  assert.match(signInScreen, /setEmailError\('Enter a valid email address\.'\)/);
  assert.match(signInScreen, /accessibilityRole=\{emailError \? 'alert' : undefined\}/);
  assert.match(signInScreen, /setEmailError\(''\); setCooldownNow/);
});
