export function getEmptyOffersCopy(workspaceLoadState) {
  if (workspaceLoadState === 'refreshing') {
    return {
      title: 'Refreshing your offer list',
      message: 'Your last loaded list was empty. The latest offers will appear when this check finishes.'
    };
  }
  if (workspaceLoadState === 'stale') {
    return {
      title: 'No offers in the last loaded list',
      message: 'We couldn’t confirm your latest offers. Refresh your workspace before treating this list as current.'
    };
  }
  return {
    title: 'No saved offers yet',
    message: 'Choose Start an offer above to prepare one now, or Create draft to save a buyer and optional price first.'
  };
}
