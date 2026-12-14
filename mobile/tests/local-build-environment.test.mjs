import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadLocalBuildEnvironment } from '../src/config/local-build-environment.mjs';

test('local preflight reads project .env values without mutating or logging them', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'hof-local-env-'));
  try {
    writeFileSync(join(projectRoot, '.env'), [
      'EXPO_PUBLIC_SUPABASE_URL=https://local-project.supabase.co',
      'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_local',
      'EXPO_LOCAL_SENTINEL=private-test-value'
    ].join('\n'));
    const shell = { PATH: '/usr/bin', NODE_ENV: 'development' };
    const environment = loadLocalBuildEnvironment(projectRoot, shell);

    assert.equal(environment.EXPO_PUBLIC_SUPABASE_URL, 'https://local-project.supabase.co');
    assert.equal(environment.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, 'sb_publishable_local');
    assert.equal(environment.EXPO_LOCAL_SENTINEL, 'private-test-value');
    assert.deepEqual(shell, { PATH: '/usr/bin', NODE_ENV: 'development' });
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
});

test('local shell values override project .env values', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'hof-local-env-'));
  try {
    writeFileSync(join(projectRoot, '.env'), 'EXPO_PUBLIC_SUPABASE_URL=https://file-project.supabase.co\n');
    const environment = loadLocalBuildEnvironment(projectRoot, {
      EXPO_PUBLIC_SUPABASE_URL: 'https://shell-project.supabase.co'
    });
    assert.equal(environment.EXPO_PUBLIC_SUPABASE_URL, 'https://shell-project.supabase.co');
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
});
