import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const easConfig = JSON.parse(readFileSync(new URL('../eas.json', import.meta.url), 'utf8'));
const repo = new URL('../../', import.meta.url);

test('EAS keeps store build numbers on the remote version source', () => {
  assert.equal(easConfig.cli.appVersionSource, 'remote');
});

test('production EAS builds automatically increment developer-facing versions', () => {
  assert.equal(easConfig.build.production.autoIncrement, true);
});

test('internal preview builds stay separate from store version increments', () => {
  assert.equal(easConfig.build.preview.distribution, 'internal');
  assert.equal(easConfig.build.preview.autoIncrement, undefined);
});

test('the EAS archive keeps committed native inputs and excludes web, QA, and local files', () => {
  assert.equal(easConfig.cli.requireCommit, true);
  const directory = mkdtempSync(join(tmpdir(), 'hof-eas-ignore-'));
  try {
    execFileSync('git', ['init', '--quiet', directory]);
    const rules = join(directory, '.gitignore');
    copyFileSync(new URL('.easignore', repo), rules);
    const trackedNativeInputs = execFileSync('git', [
      'ls-files', '-z', 'mobile/src', 'mobile/scripts', 'mobile/assets'
    ], { cwd: repo, encoding: 'utf8' }).split('\0').filter(Boolean);
    const included = [
      'mobile/App.jsx', 'mobile/app.json', 'mobile/eas.json',
      'mobile/package.json', 'mobile/package-lock.json', ...trackedNativeInputs
    ];
    const excluded = [
      '.git/objects/pack/source.pack', '.github/workflows/test.yml', 'index.html',
      'api/admin-dashboard.py', 'docs/release-evidence/qa.pdf', 'tmp/client.pdf',
      'output/signing/specimen.pdf', '20-19_0.pdf', 'supabase/migrations/schema.sql',
      'mobile/.env.local', 'mobile/.env.example', 'mobile/credentials.json',
      'mobile/ios/build/archive.xcarchive', 'mobile/android/app/release.jks',
      'mobile/node_modules/expo/AppEntry.js', 'mobile/tests/sign-in.test.mjs',
      'mobile/src/auth/.env.production', 'mobile/src/auth/client.pem',
      'mobile/assets/client-packet.pdf', 'mobile/src/qa/unsigned-lease.pdf'
    ];
    const result = spawnSync('git', ['check-ignore', '--stdin', '-z', '--no-index'], {
      cwd: directory, input: [...included, ...excluded].join('\0') + '\0', encoding: 'utf8'
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.split('\0').filter(Boolean), excluded);

    // EAS full-Git builds use this selector to remove tracked files too.
    const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: repo, encoding: 'utf8' }).split('\0').filter(Boolean);
    const ignored = new Set(execFileSync('git', [
      'ls-files', '--exclude-from', rules, '--ignored', '--cached', '-z'
    ], { cwd: repo, encoding: 'utf8' }).split('\0'));
    assert.deepEqual(tracked.filter(path => !ignored.has(path)).sort(), included.sort());
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
