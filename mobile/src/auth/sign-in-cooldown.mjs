export const SIGN_IN_RESEND_COOLDOWN_MS = 30_000;

export function addSignInResendCooldown(cooldowns, email, startedAt = Date.now()) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) return Array.isArray(cooldowns) ? cooldowns : [];
  const activeCooldowns = Array.isArray(cooldowns)
    ? cooldowns.filter(item => Number(item?.availableAt) > startedAt && item?.email !== normalizedEmail)
    : [];
  return [...activeCooldowns, {
    email: normalizedEmail,
    availableAt: startedAt + SIGN_IN_RESEND_COOLDOWN_MS
  }].slice(-10);
}

export function getSignInResendCooldownSeconds(email, cooldown, now = Date.now()) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const entry = Array.isArray(cooldown)
    ? cooldown.find(item => item?.email === normalizedEmail)
    : null;
  const availableAt = Number(entry?.availableAt || 0);
  if (!normalizedEmail || !entry || !Number.isFinite(availableAt)) return 0;
  return Math.max(0, Math.ceil((availableAt - now) / 1000));
}
