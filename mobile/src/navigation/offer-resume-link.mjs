export const OFFER_WORKSPACE_WEB_URL = 'https://www.homeofferflow.com/';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildOfferResumeUrl(offerId) {
  const id = String(offerId || '').trim();
  if (!UUID_PATTERN.test(id)) throw new TypeError('A valid saved offer ID is required.');
  return `${OFFER_WORKSPACE_WEB_URL}#hof_resume_offer=${encodeURIComponent(id)}`;
}

export async function openOfferInWebWorkspace(linking, offerId) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  await linking.openURL(buildOfferResumeUrl(offerId));
}

export async function openNewOfferInWebWorkspace(linking) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  await linking.openURL(`${OFFER_WORKSPACE_WEB_URL}#hof_mobile_start_offer=1`);
}

export async function openGuidedFormsInWebWorkspace(linking) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  await linking.openURL(`${OFFER_WORKSPACE_WEB_URL}?agent=1&workspace=relationship`);
}

export async function openRepresentationPackageInWebWorkspace(linking, transaction) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  if (!['buyer', 'tenant'].includes(transaction)) {
    throw new TypeError('Choose buyer or tenant representation.');
  }
  await linking.openURL(`${OFFER_WORKSPACE_WEB_URL}#hof_mobile_representation_package=${encodeURIComponent(transaction)}`);
}

export async function openListingToolsInWebWorkspace(linking, transaction) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  if (!['seller', 'landlord'].includes(transaction)) {
    throw new TypeError('Choose a seller or landlord listing workspace.');
  }
  const workflow = transaction === 'seller' ? 'sale_listing' : 'lease_listing';
  await linking.openURL(`${OFFER_WORKSPACE_WEB_URL}?agent=1&workflow=${workflow}`);
}

export async function openPreparedDocumentsInWebWorkspace(linking) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  await linking.openURL(`${OFFER_WORKSPACE_WEB_URL}#hof_mobile_prepared_documents=1`);
}

export async function openOfferTermsInWebWorkspace(linking, offerId) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  const url = new URL(buildOfferResumeUrl(offerId));
  url.hash = `hof_mobile_reuse_terms=${encodeURIComponent(String(offerId).trim())}`;
  await linking.openURL(url.toString());
}

export async function openOfferDuplicateInWebWorkspace(linking, offerId) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  const url = new URL(buildOfferResumeUrl(offerId));
  url.hash = `hof_mobile_duplicate_offer=${encodeURIComponent(String(offerId).trim())}`;
  await linking.openURL(url.toString());
}
