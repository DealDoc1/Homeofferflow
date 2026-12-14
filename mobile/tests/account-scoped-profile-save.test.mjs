import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountRequestGate } from '../src/data/account-request-gate.mjs';
import { mergeProfileForCurrentAccount, saveProfileForCurrentAccount } from '../src/data/account-scoped-profile-save.mjs';

test('updates profile state only if the initiating account is still current', async () => {
  const gate = createAccountRequestGate();
  gate.setUser('account-a');
  let finishSave;
  const save = new Promise((resolve) => { finishSave = resolve; });
  const updates = [];
  const result = saveProfileForCurrentAccount({
    userId: 'account-a',
    isUserCurrent: (userId) => gate.isUserCurrent(userId),
    save: () => save,
    update: (profile) => updates.push(profile)
  });

  gate.setUser('account-b');
  finishSave({ agent_name: 'Account A profile' });

  await assert.rejects(result, /Your account changed before the profile save finished/);
  assert.deepEqual(updates, []);
});

test('saves and updates profile state for the still-current account', async () => {
  const gate = createAccountRequestGate();
  gate.setUser('account-a');
  const saved = { agent_name: 'Alex Agent' };
  const updates = [];
  const result = await saveProfileForCurrentAccount({
    userId: 'account-a',
    isUserCurrent: (userId) => gate.isUserCurrent(userId),
    save: async () => saved,
    update: (profile) => updates.push(profile)
  });
  assert.equal(result, saved);
  assert.deepEqual(updates, [saved]);
});

test('refuses to start a save for an account that is no longer current', async () => {
  const gate = createAccountRequestGate();
  gate.setUser('account-b');
  let saveCalled = false;
  await assert.rejects(saveProfileForCurrentAccount({
    userId: 'account-a',
    isUserCurrent: (userId) => gate.isUserCurrent(userId),
    save: async () => { saveCalled = true; return {}; },
    update() {}
  }), /Your account changed before the profile save finished/);
  assert.equal(saveCalled, false);
});

test('drops a queued state update if the account changes before React applies it', async () => {
  const gate = createAccountRequestGate();
  gate.setUser('account-a');
  let queuedUpdater;
  await saveProfileForCurrentAccount({
    userId: 'account-a',
    isUserCurrent: (userId) => gate.isUserCurrent(userId),
    save: async () => ({ agent_name: 'Account A profile' }),
    update: (savedProfile) => {
      queuedUpdater = (workspace) => mergeProfileForCurrentAccount(
        workspace,
        'account-a',
        savedProfile,
        (userId) => gate.isUserCurrent(userId)
      );
    }
  });

  gate.setUser('account-b');
  const accountBWorkspace = { account: { id: 'account-b' }, profile: { agent_name: 'Account B profile' } };
  assert.equal(queuedUpdater(accountBWorkspace), accountBWorkspace);
});
