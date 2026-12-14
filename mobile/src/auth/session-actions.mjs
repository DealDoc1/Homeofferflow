import { runSingleFlightAction } from '../data/single-flight-action.mjs';

const SESSION_ACTION_TIMEOUT_MS = 20_000;
export const SESSION_ACTION_UNCONFIRMED_MESSAGE = 'We couldn’t confirm whether sign-out finished. The original request may still finish. Wait briefly and check your sign-in status before trying again.';

export function signOutThisDevice(auth) {
  return auth.signOut({ scope: 'local' });
}

export function signOutEverywhere(auth) {
  return auth.signOut({ scope: 'global' });
}

export async function runSessionAction(lock, setBusy, action, { timeoutMs = SESSION_ACTION_TIMEOUT_MS } = {}) {
  if (lock.current) return undefined;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TypeError('A positive sign-out timeout is required.');
  // Keep the operation guard until Auth actually settles, even if the UI stops
  // waiting. A deadline cannot cancel or prove completion of a sign-out.
  const operation = runSingleFlightAction(lock, async () => {
    setBusy(true);
    return action();
  });
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(SESSION_ACTION_UNCONFIRMED_MESSAGE), {
      code: 'session_action_unconfirmed'
    })), timeoutMs);
  });
  try {
    return await Promise.race([operation, deadline]);
  } finally {
    clearTimeout(timer);
    setBusy(false);
  }
}
