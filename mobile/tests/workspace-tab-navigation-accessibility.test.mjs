import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const appSource = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');

test('workspace navigation exposes a labeled tab list and selected tab state', () => {
  assert.match(appSource, /<View accessibilityRole="tablist" accessibilityLabel="Agent workspace sections" style=\{styles\.tabBar\}>/);
  assert.match(appSource, /accessibilityRole="tab"[\s\S]*?accessibilityLabel=\{label\}[\s\S]*?accessibilityHint=\{key === 'offers'[\s\S]*?shows your saved offers, drafts, and signing updates\.[\s\S]*?shows your professional profile and account options\.[\s\S]*?accessibilityState=\{\{ selected: tab === key \}\}/i);
  assert.match(appSource, /\['offers', 'Offers'\],[\s\S]*?\['profile', 'Profile'\]/);
});

test('tab changes preserve unsaved profile edits before switching sections', () => {
  assert.match(appSource, /const changeTab = \(nextTab\) => \{\s*if \(nextTab === tab\) return;\s*confirmProfileEditExit\(\(\) => setTab\(nextTab\)\);\s*\};/);
});
