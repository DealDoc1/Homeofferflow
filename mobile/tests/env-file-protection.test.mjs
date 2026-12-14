import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function isIgnored(path) {
  const result = spawnSync('git', ['check-ignore', '--quiet', '--no-index', path], {
    cwd: repoRoot,
    encoding: 'utf8'
  });
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new Error(result.stderr || `git check-ignore failed for ${path}`);
}

test('tracks the safe mobile example but ignores actual local environment files', () => {
  assert.equal(isIgnored('mobile/.env.example'), false);
  for (const path of [
    'mobile/.env',
    'mobile/.env.local',
    'mobile/.env.production',
    'mobile/.env.production.local'
  ]) {
    assert.equal(isIgnored(path), true, `${path} must remain private`);
  }
  execFileSync('git', ['check-ignore', '--quiet', '--no-index', 'mobile/.env.local'], { cwd: repoRoot });
});
