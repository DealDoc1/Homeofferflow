import { isValidAgentEmail } from '../auth/magic-link.mjs';

const PROFESSIONAL_PROFILE_FIELDS = Object.freeze([
  ['agent_name', 'name'],
  ['license_number', 'license number'],
  ['agent_email', 'business email'],
  ['agent_phone', 'phone']
]);

const SAFE_PROFILE_SAVE_MESSAGES = new Set([
  'Sign in to save your profile.',
  'A profile save is still being confirmed. Wait briefly, then refresh your profile before retrying.',
  'We couldn’t verify your profile. Try again.',
  'We couldn’t save your profile. Your entries are still here; try again.',
  'Saving your profile took too long. Your entries are still here; try again.',
  'Your account changed before the profile save finished. Refresh your workspace before continuing.'
]);
const PROFESSIONAL_PROFILE_FIELD_LABELS = new Set(PROFESSIONAL_PROFILE_FIELDS.map(([, label]) => label));

export function describeProfessionalProfileSaveError(error) {
  if (error?.status === 401 || error?.code === 'unauthorized') {
    return 'Please sign in again to save your profile. Your entries are still here.';
  }

  if (error instanceof TypeError && Array.isArray(error.fields)) {
    const missing = error.fields.filter(field => PROFESSIONAL_PROFILE_FIELD_LABELS.has(field));
    if (error.message === 'Enter a valid business email.' && missing.includes('business email')) return error.message;
    if (missing.length) return `Complete your ${describeMissingProfessionalProfileFields(missing)} before saving.`;
  }

  return SAFE_PROFILE_SAVE_MESSAGES.has(error?.message)
    ? error.message
    : 'We couldn’t save your profile. Your entries are still here; try again.';
}

export function getProfessionalProfileDisplay(profile = {}, accountEmail = '') {
  const clean = value => String(value ?? '').trim();
  return {
    name: clean(profile?.agent_name),
    email: clean(profile?.agent_email) || clean(accountEmail),
    phone: clean(profile?.agent_phone),
    brokerage: clean(profile?.brokerage_name),
    license: clean(profile?.license_number)
  };
}

export function getProfessionalProfileSetup(profile = {}, accountEmail = '') {
  const candidate = { ...profile, agent_email: String(profile?.agent_email || '').trim() || String(accountEmail || '').trim() };
  const validation = validateProfessionalProfile(candidate);
  return { complete: validation.valid, missing: validation.missing };
}

export function shouldPromptProfessionalProfileCompletion(profile = {}, accountEmail = '', workspaceLoadState = '') {
  return workspaceLoadState === 'ready' && !getProfessionalProfileSetup(profile, accountEmail).complete;
}

export function validateProfessionalProfile(values = {}) {
  const profile = Object.fromEntries(PROFESSIONAL_PROFILE_FIELDS.map(([key]) => [key, String(values?.[key] ?? '').trim()]));
  const missing = PROFESSIONAL_PROFILE_FIELDS.filter(([key]) => !profile[key]).map(([, label]) => label);
  if (profile.agent_email && !isValidAgentEmail(profile.agent_email) && !missing.includes('business email')) {
    missing.push('business email');
  }
  return { valid: missing.length === 0, missing, profile };
}

export function hasProfessionalProfileChanges(values = {}, initialValues = {}) {
  return PROFESSIONAL_PROFILE_FIELDS.some(([key]) =>
    String(values?.[key] ?? '').trim() !== String(initialValues?.[key] ?? '').trim()
  );
}

export function describeMissingProfessionalProfileFields(missing = []) {
  const fields = Array.isArray(missing) ? missing.filter((field) => typeof field === 'string' && field.trim()) : [];
  if (fields.length < 2) return fields[0] || '';
  return `${fields.slice(0, -1).join(', ')}, and ${fields[fields.length - 1]}`;
}
