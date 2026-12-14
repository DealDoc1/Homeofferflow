import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createWorkspaceReturnRefreshGate } from '../src/navigation/workspace-return-refresh.mjs';

const appSource = await readFile(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');

test('refreshes once after an explicit web handoff leaves and returns to the app', () => {
  const gate = createWorkspaceReturnRefreshGate();
  assert.equal(gate.onAppStateChange('active'), false);
  gate.arm();
  assert.equal(gate.onAppStateChange('inactive'), false);
  assert.equal(gate.onAppStateChange('background'), false);
  assert.equal(gate.onAppStateChange('active'), true);
  assert.equal(gate.onAppStateChange('active'), false);
});

test('ignores unrelated app-state changes and cancels failed web handoffs', () => {
  const gate = createWorkspaceReturnRefreshGate();
  gate.arm();
  gate.cancel();
  assert.equal(gate.onAppStateChange('background'), false);
  assert.equal(gate.onAppStateChange('active'), false);
});

test('retains the existing return refresh while workspace workflows stay native', () => {
  assert.match(appSource, /AppState\.addEventListener\('change', \(state\) => \{\s*setPrivacyCoverVisible\(state !== 'active'\);\s*if \(workspaceReturnRefreshRef\.current\.onAppStateChange\(state\)\) void loadWorkspace\(\);/);
  assert.doesNotMatch(appSource, /openExternalWorkspace|openAccountBilling/);
  assert.doesNotMatch(appSource, /openIabsManagement\(Linking\)/);
  assert.match(appSource, /onSaveProfile=\{saveProfile\}/);
  assert.doesNotMatch(appSource, /openExternalWorkspace\(\(\) => openAccountProfile\(Linking\)\)/);
  assert.doesNotMatch(appSource, /openOfferInWebWorkspace/);
  assert.match(appSource, /onContinueOffer=\{continueOfferNatively\}/);
  assert.doesNotMatch(appSource, /openGuidedFormsInWebWorkspace/);
  assert.match(appSource, /nativePackages\.createFlow/);
  assert.doesNotMatch(appSource, /openPreparedDocumentsInWebWorkspace/);
  assert.match(appSource, /onOpenGuidedForms=\{openGuidedForms\}/);
  assert.match(appSource, /accessibilityLabel=\{openingDocumentWorkflow === 'forms' \? 'Opening Guided Forms' : 'Open Guided Forms'\}/);
});

test('covers signed-in workspace content whenever the app is inactive or backgrounded', () => {
  assert.match(appSource, /useState\(AppState\.currentState !== 'active'\)/);
  assert.match(appSource, /import \* as ScreenCapture from 'expo-screen-capture'/);
  assert.match(appSource, /enableWorkspaceCaptureProtection\(Platform\.OS, ScreenCapture\)/);
  assert.match(appSource, /disableWorkspaceCaptureProtection\(Platform\.OS, ScreenCapture\)/);
  assert.match(appSource, /captureProtectionAccountId !== session\.user\.id/);
  assert.match(appSource, /setPrivacyCoverVisible\(state !== 'active'\)/);
  assert.match(appSource, /\(privacyCoverVisible \|\| captureProtectionAccountId !== session\.user\.id\) && <View accessibilityLabel="Workspace privacy cover"[\s\S]*?style=\{styles\.privacyCover\}/);
  assert.match(appSource, /privacyCover: \{ \.\.\.StyleSheet\.absoluteFillObject, zIndex: 1000/);
});
