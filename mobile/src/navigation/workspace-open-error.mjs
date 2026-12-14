const ACTIONS = Object.freeze({
  offer: 'find this offer under Offers',
  startOffer: 'choose Start an offer or Start a transaction, depending on your account',
  reuseTerms: 'open the offer under Offers and choose Start an offer using terms',
  guidedForms: 'open Guided Forms from the agent dashboard',
  representation: 'choose the buyer representation agreement or Tenant Representation from the agent dashboard',
  listingTools: 'open Listing Tools and choose For Sale or For Lease',
  preparedDocuments: 'open Guided Forms and use Find a saved document'
});

export function workspaceOpenFailureMessage(action) {
  const nextStep = ACTIONS[action];
  if (!nextStep) throw new TypeError('A supported workspace action is required.');
  return `Check your connection and try again. If the link still won’t open, open homeofferflow.com in your browser, sign in, and ${nextStep}.`;
}
