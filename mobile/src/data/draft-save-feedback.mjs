export function draftSaveAuthenticationFeedback(error) {
  if (error?.code === 'account_changed') {
    return error.message || 'Your account changed while this draft was open. Switch back to the account that opened it, then try again. Your changes are still in this form.';
  }
  if (error?.code !== 'unauthorized' && error?.status !== 401) return null;
  return 'Please sign in again to save this draft. Your changes are still in this form.';
}
