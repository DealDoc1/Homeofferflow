const SESSION_REFRESH_TIMEOUT_MS = 4_000;

export function sessionExpiredError() {
  return Object.assign(new Error('Your session expired. Sign out and sign in again, then retry.'), {
    code: 'session_expired'
  });
}

export function accountChangedError(message = 'Your account changed before this request could be confirmed. Refresh your workspace.') {
  return Object.assign(new Error(message), { code: 'account_changed' });
}

function withAuthStepDeadline(operation, timeoutMs) {
  let timer;
  return Promise.race([
    Promise.resolve().then(operation),
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const error = new Error('Refreshing your sign-in took too long. Try again.');
        error.code = 'session_refresh_timeout';
        reject(error);
      }, timeoutMs);
    })
  ]).finally(() => clearTimeout(timer));
}

async function refreshAccessToken(auth, expectedUserId, signal, deadlineAt, accountChangedMessage) {
  if (!auth || !expectedUserId || typeof auth.getSession !== 'function' || typeof auth.refreshSession !== 'function') {
    throw sessionExpiredError();
  }
  const remainingMs = () => Math.max(0, deadlineAt - Date.now() - 5);
  const throwIfExpired = () => {
    if (!signal?.aborted && remainingMs() > 0) return;
    const error = new Error('The request took too long. Try again.');
    error.code = 'session_refresh_timeout';
    throw error;
  };
  throwIfExpired();

  let currentResult;
  try {
    currentResult = await withAuthStepDeadline(() => auth.getSession(), Math.min(SESSION_REFRESH_TIMEOUT_MS, remainingMs()));
  } catch (error) {
    if (error?.code === 'session_refresh_timeout') throw error;
    throw sessionExpiredError();
  }
  throwIfExpired();
  if (currentResult?.error) throw sessionExpiredError();
  const currentSession = currentResult?.data?.session;
  if (!currentSession?.user?.id) throw sessionExpiredError();
  if (currentSession.user.id !== expectedUserId) throw accountChangedError(accountChangedMessage);

  let refreshed;
  try {
    throwIfExpired();
    refreshed = await withAuthStepDeadline(() => auth.refreshSession(), Math.min(SESSION_REFRESH_TIMEOUT_MS, remainingMs()));
  } catch (error) {
    if (error?.code === 'session_refresh_timeout') throw error;
    throw sessionExpiredError();
  }
  throwIfExpired();
  const session = refreshed?.data?.session;
  if (refreshed?.error || !session?.access_token || !session.user?.id) throw sessionExpiredError();
  if (session.user.id !== expectedUserId) throw accountChangedError(accountChangedMessage);
  return session.access_token;
}

export async function refreshAccessTokenForUser({ auth, expectedUserId, timeoutMs = SESSION_REFRESH_TIMEOUT_MS * 2, accountChangedMessage }) {
  return refreshAccessToken(
    auth,
    expectedUserId,
    undefined,
    Date.now() + timeoutMs,
    accountChangedMessage
  );
}

export async function fetchWithSessionRecovery({ fetchImpl, url, request, accessToken, auth, expectedUserId, signal, deadlineAt, accountChangedMessage }) {
  if (signal?.aborted || Date.now() >= deadlineAt) {
    const error = new Error('The request took too long. Try again.');
    error.code = 'session_refresh_timeout';
    throw error;
  }
  const send = token => fetchImpl(url, {
    ...request,
    headers: { ...request.headers, Authorization: `Bearer ${token}` },
    ...(signal ? { signal } : {})
  });
  let response = await send(accessToken);
  if (response.status !== 401) return response;
  if (signal?.aborted || Date.now() >= deadlineAt) return response;
  const refreshedToken = await refreshAccessToken(auth, expectedUserId, signal, deadlineAt, accountChangedMessage);
  return send(refreshedToken);
}
