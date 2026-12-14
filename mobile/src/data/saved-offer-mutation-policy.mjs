export function canMutateSavedOffer(workspaceLoadState, draftSnapshotInvalidated = false) {
  return workspaceLoadState === 'ready' && !draftSnapshotInvalidated;
}
