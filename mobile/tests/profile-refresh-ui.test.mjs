import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const profile = app.match(/function ProfileScreen\([\s\S]*?(?=\nfunction WorkspaceScreen\()/)?.[0] || '';

test('keeps the loaded profile summary visible while a refresh runs', () => {
  assert.match(profile, /workspaceLoadState === 'refreshing'/);
  assert.match(profile, /Refreshing your account information/);
  assert.match(profile, /refreshControl=\{<RefreshControl refreshing=\{workspaceLoadState === 'refreshing'\} onRefresh=\{onRefresh\} tintColor=\{colors\.accent\} \/>\}/);
  assert.match(profile, /workspaceLoadState === 'loading'/);
  assert.match(app, /<ProfileScreen[^>]*workspaceLoadState=\{workspaceLoadState\}/);
});

test('IABS manages its own current read while access details retain safe retry', () => {
  assert.ok(profile.includes('<NativeIabsCard onLoad={onIabsLoad}'));
  assert.ok(!profile.includes('workspace.iabsDocument.original_filename'));
  assert.match(profile, /We couldn’t refresh access details\. Showing the last loaded information\./);
  assert.match(profile, /workspace\.subscription\.status/);
  assert.match(profile, /onPress=\{onRefresh\}/);
  assert.match(app, /retainWorkspaceSnapshotsOnPartialFailure\(current, result, userId\)/);
});

test('prevents duplicate plan retries while account data is refreshing', () => {
  assert.match(profile, /const retryingWorkspace = workspaceLoadState === 'refreshing'/);
  assert.match(profile, /accessibilityLabel=\{retryingWorkspace \? 'Checking plan and access status' : 'Retry plan and access status'\}[^>]*accessibilityState=\{\{ disabled: retryingWorkspace, busy: retryingWorkspace \}\} disabled=\{retryingWorkspace\}/);
  assert.equal((profile.match(/onPress=\{onRefresh\}/g) || []).length, 2);
});

test('Profile refresh uses the account-only loader and leaves offer loading to the Offers tab', () => {
  assert.match(app, /function WorkspaceScreen\([\s\S]*?onRefreshProfile/);
  assert.match(app, /<ProfileScreen[^>]*onRefresh=\{refreshProfileWithEditGuard\}/);
  assert.match(app, /const loadProfile = useCallback\(\(\) => loadWorkspace\(\{ includeOffers: !hasLoadedWorkspace \}\)/);
  assert.match(app, /loadAgentWorkspace\(supabase, userId, \{ includeOffers \}\)/);
});

test('profile refresh joins an in-flight full workspace refresh for the same account', () => {
  assert.match(app, /if \(!includeOffers\) \{\s*const workspaceRequest = workspaceRequestCoalescerRef\.current\.get\(JSON\.stringify\(\[userId, 'workspace'\]\)\);\s*if \(workspaceRequest\) return workspaceRequest;/);
  assert.match(app, /const scope = includeOffers \? 'workspace' : 'profile';/);
});
