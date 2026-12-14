const ACCOUNT_CHANGED_MESSAGE = 'Your account changed before the profile save finished. Refresh your workspace before continuing.';

export async function saveProfileForCurrentAccount({ userId, isUserCurrent, save, update }) {
  if (!userId || typeof isUserCurrent !== 'function' || !isUserCurrent(userId)) {
    throw new Error(ACCOUNT_CHANGED_MESSAGE);
  }
  const savedProfile = await save();
  if (!isUserCurrent(userId)) throw new Error(ACCOUNT_CHANGED_MESSAGE);
  update(savedProfile);
  return savedProfile;
}

export function mergeProfileForCurrentAccount(workspace, userId, savedProfile, isUserCurrent) {
  if (!userId || typeof isUserCurrent !== 'function' || !isUserCurrent(userId)) return workspace;
  return { ...workspace, profile: { ...workspace.profile, ...savedProfile } };
}
