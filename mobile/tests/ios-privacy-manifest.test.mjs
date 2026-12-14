import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { collectRequiredReasonApis, validateIosPrivacyManifest } from '../scripts/ios-privacy-manifest.mjs';
import { validateInstalledIosPrivacyManifest } from '../scripts/check-ios-privacy-manifest.mjs';

const appConfig = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const packageConfig = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const installedRequirements = collectRequiredReasonApis();

test('app privacy manifest covers required-reason APIs declared by installed native dependencies', () => {
  assert.ok(installedRequirements.size > 0, 'installed native dependencies should provide privacy manifests');
  assert.ok(installedRequirements.has('NSPrivacyAccessedAPICategoryDiskSpace'), 'nested Expo native packages should be included');
  assert.deepEqual(validateIosPrivacyManifest(appConfig, installedRequirements), []);
});

test('app privacy manifest reports linked transaction and account data for app functionality', () => {
  const entries = appConfig.expo.ios.privacyManifests.NSPrivacyCollectedDataTypes;
  const types = new Set(entries.map((entry) => entry.NSPrivacyCollectedDataType));
  for (const type of [
    'NSPrivacyCollectedDataTypeEmailAddress',
    'NSPrivacyCollectedDataTypeName',
    'NSPrivacyCollectedDataTypeOtherDataTypes',
    'NSPrivacyCollectedDataTypeOtherFinancialInfo',
    'NSPrivacyCollectedDataTypeOtherUserContent',
    'NSPrivacyCollectedDataTypePhoneNumber',
    'NSPrivacyCollectedDataTypePhysicalAddress',
    'NSPrivacyCollectedDataTypePurchaseHistory',
    'NSPrivacyCollectedDataTypeUserID'
  ]) assert.ok(types.has(type), `${type} should be disclosed`);
  assert.ok(entries.every((entry) => entry.NSPrivacyCollectedDataTypeLinked === true));
  assert.ok(entries.every((entry) => entry.NSPrivacyCollectedDataTypeTracking === false));
  assert.ok(entries.every((entry) => entry.NSPrivacyCollectedDataTypePurposes.includes('NSPrivacyCollectedDataTypePurposeAppFunctionality')));
});

test('app privacy manifest validation identifies an omitted dependency reason', () => {
  const errors = validateIosPrivacyManifest({ expo: { ios: { privacyManifests: { NSPrivacyAccessedAPITypes: [] } } } }, new Map([
    ['NSPrivacyAccessedAPICategoryUserDefaults', new Set(['CA92.1'])]
  ]));
  assert.match(errors.join(' '), /NSPrivacyAccessedAPICategoryUserDefaults \(CA92\.1\)/);
});

test('post-install privacy check fails if it runs before native dependencies are installed', () => {
  assert.match(validateInstalledIosPrivacyManifest(appConfig, new Map()).join(' '), /run this check after dependency installation/);
});

test('EAS runs the package-reason scan after install and preflight keeps its local check', () => {
  assert.equal(packageConfig.scripts['eas-build-pre-install'], 'node scripts/check-eas-build-env.mjs');
  assert.equal(packageConfig.scripts['eas-build-post-install'], 'node scripts/check-ios-privacy-manifest.mjs');
  assert.match(packageConfig.scripts['build:preflight'], /check-eas-build-env\.mjs && node scripts\/check-ios-privacy-manifest\.mjs/);
});
