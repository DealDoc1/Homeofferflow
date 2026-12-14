export function resetOfferFiltersAndReturnFocus({ clearSearch, setStatusFilter, searchInputRef, scheduleFrame }) {
  clearSearch();
  setStatusFilter('all');
  scheduleFrame(() => searchInputRef.current?.focus());
}
