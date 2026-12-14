import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { formatWorkspaceRefreshTime, getWorkspaceLoadAnnouncement, getWorkspaceLoadState } from '../src/data/workspace-load-state.mjs';

const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');

test('keeps the initial loading state while no workspace has loaded', () => {
  assert.equal(getWorkspaceLoadState({ loading: true }), 'loading');
});

test('reports initial errors without implying that saved account data is available', () => {
  assert.equal(getWorkspaceLoadState({ loadError: 'offline' }), 'initial-error');
});

test('marks a failed refresh as stale only after a successful workspace load', () => {
  assert.equal(getWorkspaceLoadState({ loading: true, hasLoadedWorkspace: true }), 'refreshing');
  assert.equal(getWorkspaceLoadState({ loadError: 'offline', hasLoadedWorkspace: true }), 'stale');
});

test('returns to the normal ready state after a successful refresh', () => {
  assert.equal(getWorkspaceLoadState({ hasLoadedWorkspace: true }), 'ready');
});

test('formats the last successful workspace refresh and omits invalid or missing times', () => {
  assert.equal(formatWorkspaceRefreshTime(null), '');
  assert.equal(formatWorkspaceRefreshTime('not-a-date'), '');
  const actual = formatWorkspaceRefreshTime('2026-10-25T15:00:00.000Z');
  assert.match(actual, /^Last refreshed .+\.$/);
});

test('announces stale and refreshing account-data safeguards concisely', () => {
  assert.match(getWorkspaceLoadAnnouncement('stale'), /may be out of date/);
  assert.match(getWorkspaceLoadAnnouncement('stale'), /editing and reuse are paused/i);
  assert.match(getWorkspaceLoadAnnouncement('stale'), /try again/i);
  assert.match(getWorkspaceLoadAnnouncement('refreshing'), /until refresh completes/);
  assert.equal(getWorkspaceLoadAnnouncement('ready'), '');
  assert.equal(getWorkspaceLoadAnnouncement('initial-error'), '');
});

test('wires last-refresh time to the stale workspace notice and clears it on account changes', () => {
  assert.match(app, /workspaceLoadedAt=\{workspaceLoadedAt\}/);
  assert.match(app, /formatWorkspaceRefreshTime\(workspaceLoadedAt\)/);
  assert.match(app, /if \(includeOffers\) setWorkspaceLoadedAt\(Date\.now\(\)\)/);
  assert.match(app, /setWorkspaceLoadedAt\(null\)/);
  assert.match(app, /staleWorkspaceFreshness/);
});

test('wires VoiceOver announcements only on iOS while Android retains its live region', () => {
  assert.match(app, /getWorkspaceLoadAnnouncement, getWorkspaceLoadState/);
  assert.match(app, /if \(Platform\.OS !== 'ios'\) return;[\s\S]*?AccessibilityInfo\.announceForAccessibility\(announcement\)/);
  assert.match(app, /<View accessibilityLiveRegion="polite" style=\{styles\.staleWorkspaceNotice\}>/);
});
