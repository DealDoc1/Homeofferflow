import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { describeMissingProfessionalProfileFields, describeProfessionalProfileSaveError, getProfessionalProfileDisplay, getProfessionalProfileSetup, hasProfessionalProfileChanges, shouldPromptProfessionalProfileCompletion, validateProfessionalProfile } from '../src/data/professional-profile-setup.mjs';
import { saveAgentProfessionalProfile } from '../src/api/agent-profile.mjs';

const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const profile = app.match(/function ProfileScreen\([\s\S]*?(?=\nfunction WorkspaceScreen\()/)?.[0] || '';

test('identifies the four agent profile essentials and leaves brokerage optional', () => {
  assert.deepEqual(getProfessionalProfileSetup({}), {
    complete: false,
    missing: ['name', 'license number', 'business email', 'phone']
  });
  assert.deepEqual(getProfessionalProfileSetup({
    agent_name: '  Alex Agent ', license_number: ' TX-123 ', agent_email: 'alex@example.com', agent_phone: '2145550100'
  }), { complete: true, missing: [] });
  assert.deepEqual(getProfessionalProfileSetup({ agent_name: 'Alex', license_number: 'TX-123' }, 'alex@example.com').missing, ['phone']);
  assert.deepEqual(getProfessionalProfileSetup({ agent_email: '  ' }, 'alex@example.com').missing, ['name', 'license number', 'phone']);
  assert.deepEqual(getProfessionalProfileSetup({
    agent_name: 'Alex', license_number: 'TX-123', agent_phone: '2145550100', agent_email: 'bad-email'
  }, 'alex@example.com').missing, ['business email']);
  assert.deepEqual(getProfessionalProfileSetup({
    agent_name: 'Alex', license_number: 'TX-123', agent_phone: '2145550100'
  }, 'not-an-email').missing, ['business email']);
  assert.deepEqual(getProfessionalProfileSetup({
    agent_name: 'Alex', license_number: 'TX-123', agent_phone: '2145550100',
    agent_email: `${'a'.repeat(250)}@example.com`
  }).missing, ['business email']);
  assert.equal(describeMissingProfessionalProfileFields(['name']), 'name');
  assert.equal(describeMissingProfessionalProfileFields(['name', 'license number', 'phone']), 'name, license number, and phone');
});

test('profile save feedback preserves actionable safe errors and hides backend details', () => {
  assert.equal(describeProfessionalProfileSaveError(new Error('Saving your profile took too long. Your entries are still here; try again.')),
    'Saving your profile took too long. Your entries are still here; try again.');
  assert.equal(describeProfessionalProfileSaveError(Object.assign(new TypeError('Complete all fields'), { fields: ['license number'] })),
    'Complete your license number before saving.');
  assert.equal(describeProfessionalProfileSaveError(new Error('PostgrestException: violates row-level security policy at profiles.upsert')),
    'We couldn’t save your profile. Your entries are still here; try again.');
  assert.equal(describeProfessionalProfileSaveError(Object.assign(new Error('JWT expired'), { status: 401 })),
    'Please sign in again to save your profile. Your entries are still here.');
});

test('prompts for profile completion only from a fresh, incomplete workspace', () => {
  assert.equal(shouldPromptProfessionalProfileCompletion({}, 'agent@example.com', 'ready'), true);
  assert.equal(shouldPromptProfessionalProfileCompletion({
    agent_name: 'Alex Agent', license_number: 'TX-123', agent_phone: '2145550100'
  }, 'alex@example.com', 'ready'), false);
  for (const state of ['loading', 'initial-error', 'refreshing', 'stale']) {
    assert.equal(shouldPromptProfessionalProfileCompletion({}, 'agent@example.com', state), false);
  }
});

test('normalizes profile display values and falls back to account email when saved email is blank', () => {
  assert.deepEqual(getProfessionalProfileDisplay({
    agent_name: '  Alex Agent  ', agent_email: '   ', agent_phone: ' 214-555-0100 ',
    brokerage_name: ' North Realty ', license_number: ' TX-123 '
  }, ' alex@example.com '), {
    name: 'Alex Agent', email: 'alex@example.com', phone: '214-555-0100',
    brokerage: 'North Realty', license: 'TX-123'
  });
  assert.equal(getProfessionalProfileDisplay({ agent_name: '   ' }, 'agent@example.com').name, '');
});

test('offers a profile completion path only from confirmed current profile data', () => {
  assert.match(profile, /getProfessionalProfileSetup\(profile, workspace\.account\.email\)/);
  assert.match(profile, /workspaceLoadState === 'ready' && !profileSetup\.complete/);
  assert.match(profile, /finish your profile and make repeat offers faster/);
  assert.match(profile, /Brokerage and team details are optional/);
  assert.match(profile, /All four fields are required to complete your profile/);
  assert.match(profile, /accessibilityLabel="Complete your professional profile"/);
  assert.match(profile, /Save profile/);
  assert.match(profile, /Edit professional profile/);
  assert.match(profile, /getProfessionalProfileDisplay\(profile, workspace\.account\.email\)/);
});

test('offers completion from the offers dashboard and keeps it a non-blocking profile-tab handoff', () => {
  const workspace = app.match(/function WorkspaceScreen\([\s\S]*?(?=\nexport default function App\()/)?.[0] || '';
  assert.match(workspace, /shouldPromptProfessionalProfileCompletion\(workspace\.profile, workspace\.account\.email, workspaceLoadState\)/);
  assert.match(workspace, /const \[profileSetupNudgeDismissed, setProfileSetupNudgeDismissed\] = useState\(false\)/);
  assert.match(workspace, /const showProfileSetupNudge = !profileSetupNudgeDismissed\s+&& shouldPromptProfessionalProfileCompletion/);
  assert.match(workspace, /showProfileSetupNudge && \(/);
  assert.match(workspace, /Add your \{describeMissingProfessionalProfileFields\(profileSetup\.missing\)\} to make repeat offers faster/);
  assert.match(workspace, /accessibilityRole="button" accessibilityLabel="Complete your professional profile"[\s\S]*?onPress=\{\(\) => setTab\('profile'\)\}/);
  assert.match(workspace, /accessibilityRole="button" accessibilityLabel="Dismiss profile completion reminder" accessibilityHint="Hides this reminder for this session\. Your profile is unchanged\." onPress=\{dismissProfileSetupNudge\}/);
  assert.match(workspace, /const dismissProfileSetupNudge = \(\) => \{\s*setProfileSetupNudgeDismissed\(true\);\s*requestAnimationFrame\(\(\) => \{\s*const heading = recentOffersHeadingRef\.current;\s*if \(heading\) AccessibilityInfo\.sendAccessibilityEvent\(heading, 'focus'\);\s*\}\);\s*\};/);
  assert.match(workspace, /<Text ref=\{recentOffersHeadingRef\} accessible accessibilityRole="header" style=\{styles\.sectionTitle\}>Recent offers<\/Text>/);
  assert.match(app, /<WorkspaceScreen key=\{session\.user\.id\}/);
});

test('profile keyboard advances through the required fields and finishes cleanly', () => {
  assert.match(profile, /const profileFields = \[/);
  assert.match(profile, /profileFields\.map\(\(\[field, label, keyboardType\], index\)/);
  assert.match(profile, /profileInputRefs\.current\[nextField\]\?\.focus\(\)/);
  assert.match(profile, /else Keyboard\.dismiss\(\)/);
  assert.match(profile, /returnKeyType=\{index === profileFields\.length - 1 \? 'done' : 'next'\}/);
});

test('profile save and validation actions remain tappable while the keyboard is open', () => {
  assert.match(profile, /<ScrollView\s+contentContainerStyle=\{styles\.profileContent\}\s+keyboardShouldPersistTaps="handled"/);
  assert.match(profile, /onPress=\{submitProfile\}/);
});

test('profile save rejects a second tap before React updates the disabled button', () => {
  assert.match(profile, /const profileSaveInFlightRef = useRef\(false\);/);
  assert.match(profile, /const submitProfile = async \(\) => \{\s*if \(profileSaveInFlightRef\.current\) return;[\s\S]*?profileSaveInFlightRef\.current = true;/);
  assert.match(profile, /finally \{\s*profileSaveInFlightRef\.current = false;\s*setProfileSaving\(false\);/);
});

test('profile editor exits dismiss the keyboard after save, cancel, or refresh', () => {
  assert.match(profile, /if \(!editingProfile \|\| workspaceLoadState === 'ready'\) return;\s*Keyboard\.dismiss\(\);\s*setEditingProfile\(false\)/);
  assert.match(profile, /const saved = await onSaveProfile\(profileDraft\);\s*Keyboard\.dismiss\(\);\s*setProfileDraft/);
  assert.match(profile, /onPress=\{\(\) => \{ Keyboard\.dismiss\(\); setEditingProfile\(false\); onProfileEditDirtyChange\(false\); setProfileMessage\(''\); \}\}/);
});

test('validates the four required fields before saving', () => {
  assert.deepEqual(validateProfessionalProfile({}).missing, ['name', 'license number', 'business email', 'phone']);
  assert.deepEqual(validateProfessionalProfile({ agent_name: 'A', license_number: '1', agent_email: 'bad', agent_phone: '2' }).missing, ['business email']);
  assert.equal(validateProfessionalProfile({ agent_name: ' A ', license_number: ' 1 ', agent_email: 'a@example.com', agent_phone: ' 2 ' }).valid, true);
});

test('detects meaningful unsaved profile changes and ignores surrounding whitespace', () => {
  const original = { agent_name: 'Alex Agent', license_number: 'TX-123', agent_email: 'alex@example.com', agent_phone: '2145550100' };
  assert.equal(hasProfessionalProfileChanges({ ...original }, original), false);
  assert.equal(hasProfessionalProfileChanges({ ...original, agent_name: ' Alex Agent ' }, original), false);
  assert.equal(hasProfessionalProfileChanges({ ...original, agent_phone: '2145550199' }, original), true);
  assert.equal(hasProfessionalProfileChanges({ ...original, agent_phone: '' }, original), true);
});

test('confirms before a dirty profile editor is unmounted or the account signs out', () => {
  const workspace = app.match(/function WorkspaceScreen\([\s\S]*?(?=\nexport default function App\()/)?.[0] || '';
  assert.match(app, /onProfileEditDirtyChange\(hasProfessionalProfileChanges\(next, profileInitialValuesRef\.current\)\)/);
  assert.match(workspace, /const confirmProfileEditExit = \(continueAction\) => \{/);
  assert.match(workspace, /if \(!profileEditDirty\) \{\s*continueAction\(\);\s*return;/);
  assert.match(workspace, /Alert\.alert\('Discard unsaved profile changes\?', 'Your profile edits have not been saved\.'/);
  assert.match(workspace, /onPress: \(\) => \{ setProfileEditDirty\(false\); continueAction\(\); \}/);
  assert.match(workspace, /const changeTab = \(nextTab\) => \{[\s\S]*?confirmProfileEditExit\(\(\) => setTab\(nextTab\)\)/);
  assert.match(workspace, /const signOutWithProfileEditGuard = \(\) => confirmProfileEditExit\(onSignOut\)/);
  assert.match(workspace, /const refreshProfileWithEditGuard = \(\) => confirmProfileEditExit\(onRefreshProfile\)/);
  assert.match(app, /BackHandler\.addEventListener\('hardwareBackPress',[\s\S]*?confirmProfileEditExit\(\(\) => BackHandler\.exitApp\(\)\)/);
  assert.match(app, /return \(\) => subscription\.remove\(\);/);
  assert.match(workspace, /onPress=\{signOutWithProfileEditGuard\}/);
  assert.match(workspace, /onRevokeSessions=\{\(\) => confirmProfileEditExit\(onRevokeSessions\)\}/);
  assert.match(profile, /setEditingProfile\(false\);\s*onProfileEditDirtyChange\(false\);\s*setProfileMessage\('Profile saved\.'\)/);
  assert.match(workspace, /onProfileEditDirtyChange=\{setProfileEditDirty\}/);
  assert.match(workspace, /onRefresh=\{refreshProfileWithEditGuard\}/);
});

test('returns focus to the first invalid profile field after validation fails', () => {
  assert.match(profile, /const firstInvalidField = profileFields\.find\(\(\[, label\]\) => error\?\.fields\?\.includes\(label\.toLowerCase\(\)\)\)\?\.\[0\];\s*if \(firstInvalidField\) profileInputRefs\.current\[firstInvalidField\]\?\.focus\(\);/);
  assert.match(profile, /accessibilityLiveRegion="polite" style=\{styles\.iabsStatus\}>\{profileMessage\}/);
  assert.match(profile, /setProfileMessage\(describeProfessionalProfileSaveError\(error\)\)/);
});

test('closes profile editing when workspace refresh makes the edit snapshot stale', () => {
  assert.match(profile, /if \(!editingProfile \|\| workspaceLoadState === 'ready'\) return;[\s\S]*?setEditingProfile\(false\);[\s\S]*?setProfileDraft\(\{\}\);[\s\S]*?Your profile is refreshing, so your unsaved changes were not saved\./);
  assert.match(profile, /if \(workspaceLoadState !== 'ready'\) return;[\s\S]*?const submitProfile = async \(\) => \{\s*if \(profileSaveInFlightRef\.current\) return;\s*if \(workspaceLoadState !== 'ready'\)/);
  assert.match(profile, /workspaceLoadState !== 'ready' && workspaceLoadState !== 'stale'[\s\S]*?Refresh account information/);
  assert.match(profile, /!editingProfile && workspaceLoadState === 'ready' && profileSetup\.complete/);
});

test('updates the canonical profile for an approved login alias', async () => {
  const calls = [];
  const client = { from(table) {
    const query = { table, values: null, filters: {}, select(value) { this.selection = value; return this; },
      eq(key, value) { this.filters[key] = value; return this; },
      async maybeSingle() {
        calls.push([table, this.selection, this.filters]);
        if (table === 'hof_agent_profile_aliases') return { data: { canonical_user_id: 'canonical-id' }, error: null };
      },
      update(values) { this.values = values; this.operation = 'update'; return this; },
      upsert(values, options) { this.values = values; this.options = options; this.operation = 'upsert'; return this; },
      async single() { calls.push([table, this.values, this.filters, this.options, this.operation]); return { data: { ...this.values, brokerage_name: 'North Realty' }, error: null }; }
    };
    return query;
  } };
  const result = await saveAgentProfessionalProfile(client, 'login-id', { agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100' });
  assert.equal(result.agent_name, 'Alex');
  assert.equal(calls.length, 2, 'the profile is saved without a read-then-write race');
  assert.equal(calls[1][1].user_id, 'canonical-id');
  assert.equal(calls[1][1].brokerage_name, undefined);
  assert.deepEqual(calls[1][2], { user_id: 'canonical-id' });
  assert.equal(calls[1][4], 'update', 'approved aliases use their linked-profile update policy');
});

test('atomically creates or updates the owner profile and preserves values on a definite save failure', async () => {
  let saved;
  let conflictKey;
  const client = { from(table) { return { select() { return this; }, eq() { return this; }, async maybeSingle() {
    return { data: null, error: null };
  }, upsert(values, options) { saved = values; conflictKey = options.onConflict; return this; }, async single() { return { data: null, error: new Error('write denied') }; } }; } };
  await assert.rejects(() => saveAgentProfessionalProfile(client, 'user-id', { agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100' }), /couldn’t save your profile/i);
  assert.equal(saved.user_id, 'user-id');
  assert.equal(conflictKey, 'user_id');
});

test('refreshes an expired session once and retries the same owner profile save', async () => {
  let aliasReads = 0;
  let refreshes = 0;
  let writes = 0;
  const client = {
    auth: {
      async getSession() { return { data: { session: { user: { id: 'user-id' } } }, error: null }; },
      async refreshSession() {
        refreshes += 1;
        return { data: { session: { access_token: 'fresh-token', user: { id: 'user-id' } } }, error: null };
      }
    },
    from(table) {
      const query = { select() { return this; }, eq() { return this; }, upsert(values) { this.values = values; return this; },
        async maybeSingle() {
          if (table !== 'hof_agent_profile_aliases') throw new Error(`Unexpected read: ${table}`);
          aliasReads += 1;
          return aliasReads === 1
            ? { data: null, error: { message: 'JWT expired' }, status: 401 }
            : { data: null, error: null, status: 200 };
        },
        async single() { writes += 1; return { data: { ...this.values }, error: null, status: 201 }; }
      };
      return query;
    }
  };

  const saved = await saveAgentProfessionalProfile(client, 'user-id', {
    agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100'
  });
  assert.equal(saved.agent_name, 'Alex');
  assert.equal(aliasReads, 2);
  assert.equal(refreshes, 1);
  assert.equal(writes, 1);
});

test('retries the identical profile payload once after a confirmed expired-session write response', async () => {
  let writes = 0;
  let refreshes = 0;
  const payloads = [];
  const client = {
    auth: {
      async getSession() { return { data: { session: { user: { id: 'user-id' } } }, error: null }; },
      async refreshSession() {
        refreshes += 1;
        return { data: { session: { access_token: 'fresh-token', user: { id: 'user-id' } } }, error: null };
      }
    },
    from(table) {
      const query = { select() { return this; }, eq() { return this; }, upsert(values) { payloads.push(values); return this; },
        async maybeSingle() { return { data: null, error: null, status: 200 }; },
        async single() {
          writes += 1;
          return writes === 1
            ? { data: null, error: { message: 'JWT expired' }, status: 401 }
            : { data: { ...payloads.at(-1) }, error: null, status: 201 };
        }
      };
      return query;
    }
  };
  const values = { agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100' };
  let timestampSequence = 0;
  const saved = await saveAgentProfessionalProfile(client, 'user-id', values, {
    now: () => `2026-10-26T13:19:51.${String(++timestampSequence).padStart(3, '0')}Z`
  });
  assert.equal(saved.agent_name, 'Alex');
  assert.equal(refreshes, 1);
  assert.equal(writes, 2);
  assert.equal(timestampSequence, 1);
  assert.deepEqual(payloads[0], payloads[1]);
  assert.equal(payloads[0].user_id, 'user-id');
});

test('does not retry a profile save if the session refresh fails', async () => {
  let writes = 0;
  let refreshes = 0;
  const client = {
    auth: {
      async getSession() { return { data: { session: { user: { id: 'user-id' } } }, error: null }; },
      async refreshSession() { refreshes += 1; return { data: { session: null }, error: new Error('Refresh token rejected') }; }
    },
    from(table) {
      const query = { select() { return this; }, eq() { return this; }, upsert() { return this; },
        async maybeSingle() { return { data: null, error: null }; },
        async single() { writes += 1; return { data: null, error: { message: 'JWT expired' }, status: 401 }; }
      };
      return query;
    }
  };
  await assert.rejects(
    () => saveAgentProfessionalProfile(client, 'user-id', { agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100' }),
    error => error.code === 'unauthorized' && describeProfessionalProfileSaveError(error).includes('sign in again')
  );
  assert.equal(refreshes, 1);
  assert.equal(writes, 1);
});

test('releases the profile retry guard if secure session refresh stalls', async () => {
  let refreshes = 0;
  let writes = 0;
  const client = {
    auth: {
      async getSession() { return { data: { session: { user: { id: 'user-id' } } }, error: null }; },
      refreshSession() {
        refreshes += 1;
        return refreshes === 1
          ? new Promise(() => {})
          : Promise.resolve({ data: { session: { access_token: 'fresh-token', user: { id: 'user-id' } } }, error: null });
      }
    },
    from() {
      return { select() { return this; }, eq() { return this; }, upsert() { return this; },
        async maybeSingle() { return { data: null, error: null, status: 200 }; },
        async single() {
          writes += 1;
          return writes === 1
            ? { data: null, error: { message: 'JWT expired' }, status: 401 }
            : { data: { agent_name: 'Alex' }, error: null, status: 201 };
        }
      };
    }
  };
  const values = { agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100' };
  await assert.rejects(
    () => saveAgentProfessionalProfile(client, 'user-id', values, { timeoutMs: 80 }),
    /took too long/
  );
  const saved = await saveAgentProfessionalProfile(client, 'user-id', values);
  assert.equal(saved.agent_name, 'Alex');
  assert.equal(refreshes, 1);
  assert.equal(writes, 2);
});

test('does not refresh or retry a profile save after the active account changes', async () => {
  let refreshes = 0;
  let writes = 0;
  const client = {
    auth: {
      async getSession() { return { data: { session: { user: { id: 'different-user' } } }, error: null }; },
      async refreshSession() { refreshes += 1; return { data: { session: { access_token: 'wrong-account', user: { id: 'different-user' } } }, error: null }; }
    },
    from() {
      return { select() { return this; }, eq() { return this; }, upsert() { return this; },
        async maybeSingle() { return { data: null, error: null }; },
        async single() { writes += 1; return { data: null, error: { message: 'JWT expired' }, status: 401 }; }
      };
    }
  };
  await assert.rejects(
    () => saveAgentProfessionalProfile(client, 'user-id', { agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100' }),
    /Your account changed before the profile save finished/
  );
  assert.equal(refreshes, 0);
  assert.equal(writes, 1);
});

test('stops if the refreshed profile session belongs to a different account', async () => {
  let refreshes = 0;
  let writes = 0;
  const client = {
    auth: {
      async getSession() { return { data: { session: { user: { id: 'user-id' } } }, error: null }; },
      async refreshSession() {
        refreshes += 1;
        return { data: { session: { access_token: 'wrong-account', user: { id: 'different-user' } } }, error: null };
      }
    },
    from() {
      return { select() { return this; }, eq() { return this; }, upsert() { return this; },
        async maybeSingle() { return { data: null, error: null, status: 200 }; },
        async single() { writes += 1; return { data: null, error: { message: 'JWT expired' }, status: 401 }; }
      };
    }
  };
  await assert.rejects(
    () => saveAgentProfessionalProfile(client, 'user-id', { agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100' }),
    /Your account changed before the profile save finished/
  );
  assert.equal(refreshes, 1);
  assert.equal(writes, 1);
});

test('aborts a timed-out save and releases the retry guard', async () => {
  let finishAliasLookup;
  const aliasLookup = new Promise((resolve) => { finishAliasLookup = resolve; });
  let firstAliasRead = true;
  let wasAborted = false;
  const client = { from(table) { return { select() { return this; }, eq() { return this; },
    abortSignal(signal) {
      signal.addEventListener('abort', () => {
        wasAborted = true;
        finishAliasLookup({ data: null, error: new Error('request aborted') });
      }, { once: true });
      return this;
    },
    maybeSingle() {
      if (table === 'hof_agent_profile_aliases' && firstAliasRead) {
        firstAliasRead = false;
        return aliasLookup;
      }
      return Promise.resolve({ data: null, error: null });
    },
    upsert(values) { return { select() { return this; }, async single() { return { data: values, error: null }; } }; }
  }; } };
  const values = { agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100' };
  await assert.rejects(
    saveAgentProfessionalProfile(client, 'user-id', values, { timeoutMs: 5 }),
    /took too long/
  );
  assert.equal(wasAborted, true);
  await new Promise((resolve) => setImmediate(resolve));
  const saved = await saveAgentProfessionalProfile(client, 'user-id', values);
  assert.equal(saved.agent_name, 'Alex');
});

test('releases the profile retry guard when the current-session lookup stalls', async () => {
  let releaseSession;
  let sessionCalls = 0;
  let aliasReads = 0;
  let writes = 0;
  const client = {
    auth: {
      getSession() {
        sessionCalls += 1;
        return sessionCalls === 1
          ? new Promise(resolve => { releaseSession = resolve; })
          : Promise.resolve({ data: { session: { user: { id: 'user-id' } } }, error: null });
      },
      async refreshSession() {
        return { data: { session: { access_token: 'fresh-token', user: { id: 'user-id' } } }, error: null };
      }
    },
    from(table) {
      const query = {
        values: null,
        select() { return this; },
        eq() { return this; },
        upsert(values) { this.values = values; return this; },
        async maybeSingle() {
          if (table === 'hof_agent_profile_aliases' && ++aliasReads === 1) {
            return { data: null, error: { message: 'JWT expired' }, status: 401 };
          }
          return { data: null, error: null, status: 200 };
        },
        async single() { writes += 1; return { data: { ...this.values }, error: null, status: 201 }; }
      };
      return query;
    }
  };
  const values = { agent_name: 'Alex', license_number: 'TX-9', agent_email: 'alex@example.com', agent_phone: '2145550100' };
  await assert.rejects(saveAgentProfessionalProfile(client, 'user-id', values, { timeoutMs: 120 }), /took too long/);

  let retryError;
  try {
    const saved = await saveAgentProfessionalProfile(client, 'user-id', values);
    assert.equal(saved.agent_name, 'Alex');
  } catch (error) {
    retryError = error;
  } finally {
    releaseSession?.({ data: { session: { user: { id: 'user-id' } } }, error: null });
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(retryError, undefined, 'a timed-out secure-session read must not leave profile saving locked');
  assert.equal(writes, 1);
});
