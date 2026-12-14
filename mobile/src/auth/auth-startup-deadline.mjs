export const AUTH_STARTUP_FALLBACK_MS = 15_000;

export function scheduleAuthStartupFallback(onTimeout, {
  timeoutMs = AUTH_STARTUP_FALLBACK_MS,
  setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout
} = {}) {
  if (typeof onTimeout !== 'function') throw new TypeError('An auth startup fallback callback is required.');
  if (typeof setTimeoutImpl !== 'function' || typeof clearTimeoutImpl !== 'function') {
    throw new TypeError('Auth startup timer functions are required.');
  }
  const delay = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : AUTH_STARTUP_FALLBACK_MS;
  let active = true;
  const timer = setTimeoutImpl(() => {
    if (!active) return;
    active = false;
    onTimeout();
  }, delay);
  return () => {
    if (!active) return;
    active = false;
    clearTimeoutImpl(timer);
  };
}
