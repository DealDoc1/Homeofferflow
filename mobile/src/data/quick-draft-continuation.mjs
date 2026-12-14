export function quickDraftContinuation(offer, savedDraft) {
  const propertyAddress = String(savedDraft?.property_address || offer?.property_address || '').trim();
  return {
    description: propertyAddress
      ? 'Your draft is saved. Review its details in the app before continuing the full transaction interview.'
      : 'Your draft is saved. The property address still needs to be added before preparing documents.',
    buttonLabel: 'Review saved draft'
  };
}
