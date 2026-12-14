// Compile both native clients locally without linking EAS or creating a build.
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const mobileRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const expoCli = require.resolve('expo/bin/cli');
const outputRoot = mkdtempSync(join(tmpdir(), 'hof-native-bundles-'));

for (const platform of ['ios', 'android']) {
  const result = spawnSync(process.execPath, [expoCli, 'export', '--platform', platform,
    '--output-dir', join(outputRoot, platform), '--max-workers', '2'], {
    cwd: mobileRoot,
    env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1' },
    stdio: 'inherit',
    shell: false,
  });
  if (result.error || result.status !== 0) {
    console.error(`Native ${platform} compilation failed. No cloud build or upload was started.`);
    process.exit(result.status || 1);
  }
}

console.log(`Both production bundles compiled locally: ${outputRoot}`);
console.log('Compilation only: EAS linkage, native signing and real-device behavior remain separate release checks.');
