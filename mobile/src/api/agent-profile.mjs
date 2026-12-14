import { validateProfessionalProfile } from '../data/professional-profile-setup.mjs';

const SAVE_TIMEOUT_MS = 12_000;
const SESSION_REFRESH_TIMEOUT_MS = 4_000;
const pendingProfileSaves = new Map();

function profileSaveTimeoutError() {
  return Object.assign(new Error('Saving your profile took too long. Your entries are still here; try again.'), {
    code: 'profile_save_timeout'
  });
}

function withDeadline(operation, timeoutMs, onTimeout) {
  let timer;
  return Promise.race([
    Promise.resolve().then(operation),
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        onTimeout?.();
        reject(profileSaveTimeoutError());
      }, timeoutMs);
    })
  ]).finally(() => clearTimeout(timer));
}

function attachAbortSignal(query, signal) {
  if (signal && typeof query?.abortSignal === 'function') query.abortSignal(signal);
  return query;
}

function unauthorizedProfileError() {
  return Object.assign(new Error('The profile session needs to be refreshed.'), {
    code: 'unauthorized',
    status: 401
  });
}

function accountChangedProfileError() {
  return new Error('Your account changed before the profile save finished. Refresh your workspace before continuing.');
}

function isUnauthorizedProfileResult(error, status) {
  return status === 401 || error?.status === 401 || error?.code === 'unauthorized';
}

function refreshSessionWithinDeadline(client, deadlineAt) {
  const remainingMs = deadlineAt - Date.now() - 5;
  if (remainingMs <= 0) return Promise.reject(profileSaveTimeoutError());
  let timer;
  const refresh = Promise.resolve().then(() => client.auth.refreshSession());
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(profileSaveTimeoutError()),
      Math.min(SESSION_REFRESH_TIMEOUT_MS, remainingMs));
  });
  return Promise.race([refresh, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

function getSessionWithinDeadline(client, deadlineAt) {
  const remainingMs = deadlineAt - Date.now() - 5;
  if (remainingMs <= 0) return Promise.reject(profileSaveTimeoutError());
  return withDeadline(
    () => client.auth.getSession(),
    Math.min(SESSION_REFRESH_TIMEOUT_MS, remainingMs)
  );
}

async function saveProfileOnce(client, userId, profile, signal, attempt) {
  if (!attempt.payload) {
    const alias = await attachAbortSignal(client.from('hof_agent_profile_aliases').select('canonical_user_id')
      .eq('login_user_id', userId), signal).maybeSingle();
    if (alias.error) {
      if (isUnauthorizedProfileResult(alias.error, alias.status)) throw unauthorizedProfileError();
      throw new Error('We couldn’t verify your profile. Try again.');
    }
    attempt.ownerId = alias.data?.canonical_user_id || userId;
    attempt.usesAlias = Boolean(alias.data?.canonical_user_id);
    attempt.payload = { ...profile, user_id: attempt.ownerId, updated_at: attempt.now() };
  }
  const { ownerId, usesAlias, payload } = attempt;
  // Let the profile's user_id primary key resolve concurrent first saves from
  // separate devices in one database operation. Linked sign-ins use their
  // explicit update policy; an upsert also evaluates insert policy.
  const mutation = usesAlias
    ? client.from('hof_agent_profiles').update(payload).eq('user_id', ownerId)
    : client.from('hof_agent_profiles').upsert(payload, { onConflict: 'user_id' });
  const result = await attachAbortSignal(mutation.select('agent_name,agent_email,agent_phone,brokerage_name,license_number'), signal).single();
  if (result.error || !result.data) {
    if (isUnauthorizedProfileResult(result.error, result.status)) throw unauthorizedProfileError();
    throw new Error('We couldn’t save your profile. Your entries are still here; try again.');
  }
  return result.data;
}

async function saveProfileWithSessionRecovery(client, userId, profile, signal, deadlineAt, attempt) {
  try {
    return await saveProfileOnce(client, userId, profile, signal, attempt);
  } catch (error) {
    if (error?.code !== 'unauthorized' || signal?.aborted) throw error;
    if (typeof client.auth?.refreshSession !== 'function') throw error;

    let currentSession;
    try {
      const current = typeof client.auth.getSession === 'function'
        ? await getSessionWithinDeadline(client, deadlineAt)
        : null;
      currentSession = current?.data?.session;
    } catch (sessionError) {
      if (sessionError?.code === 'profile_save_timeout' || signal?.aborted) throw profileSaveTimeoutError();
      throw unauthorizedProfileError();
    }
    if (signal?.aborted) throw new Error('Saving your profile took too long. Your entries are still here; try again.');
    if (currentSession?.user?.id && currentSession.user.id !== userId) throw accountChangedProfileError();

    let refreshed;
    try {
      refreshed = await refreshSessionWithinDeadline(client, deadlineAt);
    } catch (refreshError) {
      if (refreshError?.code === 'profile_save_timeout' || signal?.aborted) throw profileSaveTimeoutError();
      throw unauthorizedProfileError();
    }
    if (signal?.aborted) throw new Error('Saving your profile took too long. Your entries are still here; try again.');
    const refreshedSession = refreshed?.data?.session;
    if (refreshed?.error || !refreshedSession?.access_token || !refreshedSession.user?.id) throw unauthorizedProfileError();
    if (refreshedSession.user.id !== userId) throw accountChangedProfileError();

    // A 401 confirms the first database operation did not apply. Reuse its
    // owner-scoped payload and repeat the same validated upsert once.
    return saveProfileOnce(client, userId, profile, signal, attempt);
  }
}

export async function saveAgentProfessionalProfile(client, userId, values, {
  timeoutMs = SAVE_TIMEOUT_MS,
  now = () => new Date().toISOString()
} = {}) {
  if (!client || !userId) throw new Error('Sign in to save your profile.');
  const validation = validateProfessionalProfile(values);
  if (!validation.valid) {
    const error = new TypeError(validation.missing.includes('business email') && validation.profile.agent_email
      ? 'Enter a valid business email.'
      : 'Complete your name, license number, business email, and phone.');
    error.fields = validation.missing;
    throw error;
  }

  const accountKey = String(userId);
  if (pendingProfileSaves.has(accountKey)) {
    throw new Error('A profile save is still being confirmed. Wait briefly, then refresh your profile before retrying.');
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const deadlineAt = Date.now() + timeoutMs;
  const attempt = { payload: null, ownerId: null, usesAlias: false, now };
  const saveOperation = saveProfileWithSessionRecovery(client, userId, validation.profile, controller?.signal, deadlineAt, attempt);
  pendingProfileSaves.set(accountKey, saveOperation);
  saveOperation.finally(() => {
    if (pendingProfileSaves.get(accountKey) === saveOperation) pendingProfileSaves.delete(accountKey);
  }).catch(() => {});
  return withDeadline(() => saveOperation, timeoutMs, () => controller?.abort());
}
