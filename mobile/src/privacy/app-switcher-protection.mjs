let operationQueue = Promise.resolve();

function serialize(operation) {
  const result = operationQueue.then(operation, operation);
  operationQueue = result.catch(() => {});
  return result;
}

export function enableWorkspaceCaptureProtection(platform, screenCapture) {
  return serialize(async () => {
    if (platform === 'ios') {
      await screenCapture.enableAppSwitcherProtectionAsync(0.9);
      return 'ios-app-switcher-overlay';
    }
    if (platform === 'android') {
      await screenCapture.preventScreenCaptureAsync('homeofferflow-workspace');
      return 'android-secure-window';
    }
    return 'unsupported';
  });
}

export function disableWorkspaceCaptureProtection(platform, screenCapture) {
  return serialize(async () => {
    if (platform === 'ios') {
      await screenCapture.disableAppSwitcherProtectionAsync();
    } else if (platform === 'android') {
      await screenCapture.allowScreenCaptureAsync('homeofferflow-workspace');
    }
  });
}
