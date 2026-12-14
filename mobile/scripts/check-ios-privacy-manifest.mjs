import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { collectRequiredReasonApis, validateIosPrivacyManifest } from './ios-privacy-manifest.mjs';

export function validateInstalledIosPrivacyManifest(appConfig, requiredApis = collectRequiredReasonApis()) {
  if (!requiredApis.size) {
    return ['No installed native-package privacy manifests were found; run this check after dependency installation.'];
  }
  return validateIosPrivacyManifest(appConfig, requiredApis);
}

function run() {
  let appConfig = null;
  try {
    appConfig = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  } catch {
    // Keep the check's output actionable without exposing app-config contents.
  }
  const errors = validateInstalledIosPrivacyManifest(appConfig);
  if (errors.length) {
    console.error(`iOS privacy manifest is incomplete:\n- ${errors.join('\n- ')}`);
    process.exitCode = 1;
    return;
  }
  console.log('iOS privacy manifest covers installed native-package API reasons.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run();
