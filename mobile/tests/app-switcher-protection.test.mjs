import assert from 'node:assert/strict';
import test from 'node:test';
import {
  disableWorkspaceCaptureProtection,
  enableWorkspaceCaptureProtection
} from '../src/privacy/app-switcher-protection.mjs';

test('uses the native iOS app-switcher overlay without disabling ordinary screenshots', async () => {
  const calls = [];
  const screenCapture = {
    enableAppSwitcherProtectionAsync: async (intensity) => calls.push(['enable-ios', intensity]),
    disableAppSwitcherProtectionAsync: async () => calls.push(['disable-ios'])
  };
  assert.equal(await enableWorkspaceCaptureProtection('ios', screenCapture), 'ios-app-switcher-overlay');
  await disableWorkspaceCaptureProtection('ios', screenCapture);
  assert.deepEqual(calls, [['enable-ios', 0.9], ['disable-ios']]);
});

test('uses Android secure-window protection and releases the matching capture key', async () => {
  const calls = [];
  const screenCapture = {
    preventScreenCaptureAsync: async (key) => calls.push(['prevent', key]),
    allowScreenCaptureAsync: async (key) => calls.push(['allow', key])
  };
  assert.equal(await enableWorkspaceCaptureProtection('android', screenCapture), 'android-secure-window');
  await disableWorkspaceCaptureProtection('android', screenCapture);
  assert.deepEqual(calls, [
    ['prevent', 'homeofferflow-workspace'],
    ['allow', 'homeofferflow-workspace']
  ]);
});

test('serializes enable and cleanup so sign-out cannot race native protection setup', async () => {
  const calls = [];
  let releaseEnable;
  const screenCapture = {
    enableAppSwitcherProtectionAsync: () => new Promise((resolve) => {
      calls.push('enable-start');
      releaseEnable = () => { calls.push('enable-finish'); resolve(); };
    }),
    disableAppSwitcherProtectionAsync: async () => calls.push('disable')
  };
  const enable = enableWorkspaceCaptureProtection('ios', screenCapture);
  const disable = disableWorkspaceCaptureProtection('ios', screenCapture);
  await Promise.resolve();
  assert.deepEqual(calls, ['enable-start']);
  releaseEnable();
  await Promise.all([enable, disable]);
  assert.deepEqual(calls, ['enable-start', 'enable-finish', 'disable']);
});

test('does not call native capture methods on unsupported platforms', async () => {
  const screenCapture = new Proxy({}, { get: () => () => assert.fail('unexpected native call') });
  assert.equal(await enableWorkspaceCaptureProtection('web', screenCapture), 'unsupported');
  await disableWorkspaceCaptureProtection('web', screenCapture);
});
