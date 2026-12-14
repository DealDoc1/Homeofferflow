import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { formatEasBuildPreflight, validateEasBuildEnvironment, validateNodeForgeLockfile, validateZodLockfile } from '../scripts/check-eas-build-env.mjs';
import { AUTH_REDIRECT_SCHEME } from '../src/auth/auth-redirect.mjs';

const validEnvironment = {
  EXPO_PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_value'
};
const validAppConfig = { expo: {
  scheme: AUTH_REDIRECT_SCHEME,
  ios: {
    bundleIdentifier: 'com.homeofferflow.agent',
    privacyManifests: JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo.ios.privacyManifests
  },
  android: { package: 'com.homeofferflow.agent' },
  extra: { eas: { projectId: 'a12b3456-c789-4abc-8def-1234567890ab' } }
} };
const checkedInAppConfig = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));

test('build preflight defers owner setup until security blockers are cleared', () => {
  const report = formatEasBuildPreflight([
    'EXPO_PUBLIC_SUPABASE_URL is missing.',
    'EAS project is not linked: app.json must define extra.eas.projectId.',
    'node-forge@1.4.0 is affected by GHSA-86w9-cpqp-85rv.',
    'zod@3.25.76 is affected by GHSA-mrhx-c7xc-m3w5.'
  ]);
  assert.match(report, /not ready for an iPhone or Android store build yet/);
  assert.match(report, /does not block the separate browser\/PWA app/);
  assert.match(report, /Release blocker \(engineering\):/);
  assert.match(report, /No action from the project owner is needed yet/);
  assert.match(report, /After engineering clears the security gate, the project owner can link the Expo project and configure its public build settings/);
  assert.match(report, /No Expo sign-in or project setup is needed now/);
  assert.doesNotMatch(report, /Build setup \(project owner\):|run `eas init`|add the two public Supabase values/);
  assert.match(report, /A compatible, reviewed fix is required before any signed build/);
  assert.doesNotMatch(report, /Wait for a compatible, reviewed dependency fix/);
  assert.match(report, /Technical check details/);
  assert.doesNotMatch(report, /EAS project is not linked|extra\.eas\.projectId/);
  assert.doesNotMatch(report, /service_role_value|secret_value/);
  assert.match(formatEasBuildPreflight(['app.json expo.android.package is missing.']), /Correct the store app identifiers or sign-in callback setting/);
});

test('build preflight shows owner setup after the security gate is clear', () => {
  const report = formatEasBuildPreflight([
    'EXPO_PUBLIC_SUPABASE_URL is missing.',
    'EAS project is not linked: app.json must define extra.eas.projectId.'
  ]);
  assert.match(report, /Build setup \(project owner\):/);
  assert.match(report, /copy mobile\/\.env\.example to mobile\/\.env\.local/);
  assert.match(report, /project owner must sign in to the Expo account that should own this app, then run `eas init` from the mobile folder/);
});

test('a passed local preflight does not claim that the app is ready for a store release', () => {
  const report = formatEasBuildPreflight([]);
  assert.match(report, /does not block the separate browser\/PWA app/);
  assert.match(report, /Local iPhone and Android build checks passed/);
  assert.match(report, /does not create a build/);
  assert.match(report, /or verify store signing, account setup, sign-in callback settings, or device testing/);
});

test('checked-in Expo app scheme matches the native sign-in callback', () => {
  assert.equal(checkedInAppConfig.expo.scheme, AUTH_REDIRECT_SCHEME);
  assert.deepEqual(validateEasBuildEnvironment(validEnvironment, checkedInAppConfig), []);
});

test('EAS build preflight requires both public Supabase settings without revealing values', () => {
  const errors = validateEasBuildEnvironment({}, { expo: {} });
  assert.match(errors.join(' '), /EXPO_PUBLIC_SUPABASE_URL is missing/);
  assert.match(errors.join(' '), /EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing/);
  assert.equal(errors.filter(error => /Set it in the selected EAS environment for cloud builds/.test(error)).length, 2);
  assert.equal(errors.filter(error => /local preflight reads an ignored mobile \.env\.local file or this shell/.test(error)).length, 2);
  assert.match(errors.join(' '), /extra\.eas\.projectId/);
  assert.doesNotMatch(errors.join(' '), /test_value/);
});

test('EAS build preflight accepts an HTTPS Supabase URL and configured publishable key', () => {
  assert.deepEqual(validateEasBuildEnvironment(validEnvironment, validAppConfig), []);
});

test('tracked mobile environment example contains only valid public client settings', () => {
  const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  const environment = Object.fromEntries(template.split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => {
      const separator = line.indexOf('=');
      return [line.slice(0, separator), line.slice(separator + 1)];
    }));
  assert.deepEqual(Object.keys(environment).sort(), [
    'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'EXPO_PUBLIC_SUPABASE_URL'
  ]);
  assert.deepEqual(validateEasBuildEnvironment(environment, validAppConfig), []);
});

test('checked-in mobile lockfile clears the reviewed Forge and Zod gates', () => {
  const lockfile = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateNodeForgeLockfile(lockfile), []);
  assert.deepEqual(validateZodLockfile(lockfile), []);
});

test('the original vulnerable Forge release still blocks signed builds', () => {
  const errors = validateNodeForgeLockfile({ packages: { 'node_modules/node-forge': { version: '1.4.0' } } });
  assert.match(errors.join(' '), /node-forge@1\.4\.0 at node_modules\/node-forge is affected by GHSA-86w9-cpqp-85rv/);
  assert.match(errors.join(' '), /reviewed patched release/);
  assert.match(errors.join(' '), /before creating a signed build/);
});

test('node-forge versions beyond the advisory range stay blocked until an exact patch is reviewed', () => {
  const errors = validateNodeForgeLockfile({ packages: { 'node_modules/node-forge': { version: '1.4.1' } } });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /not an explicitly reviewed patched release/);
  assert.match(errors[0], /Review this exact version before creating a signed build/);
});

test('node-forge declared by build tooling cannot disappear from the resolved lockfile', () => {
  const errors = validateNodeForgeLockfile({ packages: {
    'node_modules/@expo/cli': {
      version: '58.1.14',
      dependencies: { 'node-forge': '^1.4.0' }
    }
  } });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /declares node-forge/);
  assert.match(errors[0], /does not expose a resolved node-forge package/);
});

test('a fully removed and undeclared node-forge dependency does not block the lockfile', () => {
  assert.deepEqual(validateNodeForgeLockfile({ packages: { 'node_modules/expo': { version: '58.0.17' } } }), []);
});

test('missing or unparseable node-forge lock entries fail closed', () => {
  assert.match(validateNodeForgeLockfile(null).join(' '), /does not expose a verifiable node-forge version/);
  assert.match(validateNodeForgeLockfile({ packages: { 'node_modules/node-forge': { version: 'latest' } } }).join(' '), /does not expose a verifiable node-forge version/);
  for (const version of ['1.4.1-beta.1', '1.4.1+unverified']) {
    assert.match(validateNodeForgeLockfile({ packages: { 'node_modules/node-forge': { version } } }).join(' '), /does not expose a verifiable node-forge version/);
  }
});

test('the original vulnerable Zod release still blocks signed builds', () => {
  const errors = validateZodLockfile({ packages: { 'node_modules/zod': { version: '3.25.76' } } });
  assert.match(errors.join(' '), /zod@3\.25\.76 at node_modules\/zod is affected by GHSA-mrhx-c7xc-m3w5/);
  assert.match(errors.join(' '), /patched versions start at 4\.6\.6/);
  assert.match(errors.join(' '), /compatible dependency tree before creating a signed build/);
});

test('advisory diagnostics identify the Expo packages and declared version ranges', () => {
  const lockfile = { packages: {
    'node_modules/@expo/cli': { version: '58.1.14', dependencies: { 'node-forge': '^1.4.0', zod: '^3.25.76' } },
    'node_modules/@expo/code-signing-certificates': { version: '0.0.7', dependencies: { 'node-forge': '^1.4.0' } },
    'node_modules/node-forge': { version: '1.4.0' },
    'node_modules/zod': { version: '3.25.76' },
  } };
  const forgeError = validateNodeForgeLockfile(lockfile).join(' ');
  assert.match(forgeError, /@expo\/cli@58\.1\.14 \(node-forge \^1\.4\.0\)/);
  assert.match(forgeError, /@expo\/code-signing-certificates@0\.0\.7 \(node-forge \^1\.4\.0\)/);

  const zodError = validateZodLockfile(lockfile).join(' ');
  assert.match(zodError, /@expo\/cli@58\.1\.14 \(zod \^3\.25\.76\)/);
  assert.match(zodError, /patched versions start at 4\.6\.6/);
});

test('Zod lockfile gate clears at the patched release and newer compatible major versions', () => {
  for (const version of ['4.6.6', '4.6.7', '5.0.0']) {
    assert.deepEqual(validateZodLockfile({ packages: { 'node_modules/zod': { version } } }), []);
  }
});

test('patched Zod 4 does not clear the gate while Expo tooling still declares Zod 3', () => {
  const errors = validateZodLockfile({ packages: {
    'node_modules/zod': { version: '4.6.6' },
    'node_modules/@expo/cli': {
      version: '58.1.15',
      dependencies: { zod: '^3.25.76' }
    }
  } });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /outside declared Zod 3 dependency ranges/);
  assert.match(errors[0], /@expo\/cli@58\.1\.15 \(zod \^3\.25\.76\)/);
  assert.match(errors[0], /Do not force the patched Zod 4 release into Expo tooling/);
});

test('Zod lockfile gate scans nested copies and rejects unverifiable package metadata', () => {
  assert.match(validateZodLockfile({ packages: {
    'node_modules/expo/node_modules/zod': { version: '3.25.76' }
  } }).join(' '), /at node_modules\/expo\/node_modules\/zod/);
  assert.match(validateZodLockfile({ packages: {
    'node_modules/zod': { version: 'latest' }
  } }).join(' '), /does not expose a verifiable zod version/);
  for (const version of ['4.6.6-beta.1', '4.6.6+unverified']) {
    assert.match(validateZodLockfile({ packages: { 'node_modules/zod': { version } } }).join(' '), /does not expose a verifiable zod version/);
  }
  assert.match(validateZodLockfile(null).join(' '), /does not expose a verifiable zod version/);
  assert.deepEqual(validateZodLockfile({ packages: { 'node_modules/expo': { version: '58.0.17' } } }), []);
});

test('lockfile gate scans nested copies and permits a fully removed dependency', () => {
  assert.match(validateNodeForgeLockfile({ packages: {
    'node_modules/expo/node_modules/node-forge': { version: '1.4.0' }
  } }).join(' '), /node-forge@1\.4\.0 at node_modules\/expo\/node_modules\/node-forge/);
  assert.deepEqual(validateNodeForgeLockfile({ packages: { 'node_modules/expo': { version: '58.0.17' } } }), []);
});

test('EAS build preflight accepts the legacy anon JWT and rejects privileged or unknown keys', () => {
  const jwt = (role) => `header.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.signature`;
  assert.deepEqual(validateEasBuildEnvironment({
    ...validEnvironment,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt('anon')
  }, validAppConfig), []);

  for (const key of ['sb_secret_private-value', 'sb_publishable_', jwt('service_role'), 'unexpected-key']) {
    const errors = validateEasBuildEnvironment({
      ...validEnvironment,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key
    }, validAppConfig);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /must be a Supabase publishable key or legacy anon key/);
    assert.doesNotMatch(errors.join(' '), /private-value|unexpected-key|header\./);
  }
});

test('EAS build preflight rejects malformed or insecure Supabase URLs', () => {
  for (const url of ['not a URL', 'http://project.supabase.co', 'https://user:pass@project.supabase.co']) {
    const errors = validateEasBuildEnvironment({ ...validEnvironment, EXPO_PUBLIC_SUPABASE_URL: url }, validAppConfig);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /EXPO_PUBLIC_SUPABASE_URL/);
    assert.doesNotMatch(errors[0], /user:pass/);
  }
});

test('EAS build preflight rejects a malformed or absent EAS project ID', () => {
  assert.match(validateEasBuildEnvironment(validEnvironment, {
    expo: { ...validAppConfig.expo, extra: { eas: {} } }
  }).join(' '), /EAS project is not linked/);
  const errors = validateEasBuildEnvironment(validEnvironment, {
    expo: { ...validAppConfig.expo, extra: { eas: { projectId: 'unknown-project' } } }
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /valid EAS project UUID/);
});

test('EAS build preflight rejects a native sign-in scheme mismatch', () => {
  const errors = validateEasBuildEnvironment(validEnvironment, {
    ...validAppConfig,
    expo: { ...validAppConfig.expo, scheme: 'homeofferflow-agent-staging' }
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /expo\.scheme must match the native sign-in callback scheme/);
});

test('EAS build preflight requires valid store identifiers for both platforms', () => {
  const missingErrors = validateEasBuildEnvironment(validEnvironment, {
    expo: { ...validAppConfig.expo, ios: {}, android: {} }
  });
  assert.match(missingErrors.join(' '), /expo\.ios\.bundleIdentifier is missing/);
  assert.match(missingErrors.join(' '), /expo\.android\.package is missing/);

  const malformedErrors = validateEasBuildEnvironment(validEnvironment, {
    expo: {
      ...validAppConfig.expo,
      ios: { bundleIdentifier: 'com..agent' },
      android: { package: 'com.1agent.app' }
    }
  });
  assert.match(malformedErrors.join(' '), /expo\.ios\.bundleIdentifier must be a reverse-DNS identifier/);
  assert.match(malformedErrors.join(' '), /expo\.android\.package must be a valid Android application ID/);
});
