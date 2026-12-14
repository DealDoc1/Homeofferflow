export function getWorkspaceLoadState({ loading = false, loadError = '', hasLoadedWorkspace = false } = {}) {
  if (loading && !hasLoadedWorkspace) return 'loading';
  if (loadError && hasLoadedWorkspace) return 'stale';
  if (loadError) return 'initial-error';
  return loading ? 'refreshing' : 'ready';
}

export function getWorkspaceLoadAnnouncement(state) {
  if (state === 'stale') {
    return 'Refresh failed. Your account data may be out of date. Saved-offer editing and reuse are paused. Try again.';
  }
  if (state === 'refreshing') {
    return 'Refreshing account data. Saved-offer editing and reuse are paused until refresh completes.';
  }
  return '';
}

export function formatWorkspaceRefreshTime(value) {
  if (value === null || value === undefined || value === '') return '';
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const formatted = new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
  }).format(date);
  return `Last refreshed ${formatted}.`;
}
