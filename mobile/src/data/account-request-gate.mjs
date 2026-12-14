export function createAccountRequestGate() {
  let userId = null;
  let accountEpoch = 0;
  let requestId = 0;

  return {
    setUser(nextUserId) {
      const next = nextUserId || null;
      if (next === userId) return false;
      userId = next;
      accountEpoch += 1;
      requestId += 1;
      return true;
    },
    isUserCurrent(requestUserId) {
      return !!requestUserId && requestUserId === userId;
    },
    captureAccount(requestUserId) {
      return Object.freeze({ userId: requestUserId || null, accountEpoch });
    },
    isAccountCurrent(account) {
      return !!account?.userId && account.userId === userId && account.accountEpoch === accountEpoch;
    },
    begin(requestUserId) {
      requestId += 1;
      return { userId: requestUserId || null, accountEpoch, requestId };
    },
    isCurrent(request) {
      return !!request && request.userId === userId && request.accountEpoch === accountEpoch && request.requestId === requestId;
    }
  };
}

export function createRequestCoalescer() {
  const pending = new Map();

  return {
    clear() {
      pending.clear();
    },
    get(key) {
      return pending.get(key) || null;
    },
    run(key, action) {
      const current = pending.get(key);
      if (current) return current;

      const request = Promise.resolve().then(action).finally(() => {
        if (pending.get(key) === request) pending.delete(key);
      });
      pending.set(key, request);
      return request;
    }
  };
}
