import { fetchWithSessionRecovery, accountChangedError, sessionExpiredError } from '../auth/session-recovery-fetch.mjs';
import { HOME_OFFER_FLOW_ORIGIN } from '../config/service-origin.mjs';
import { displayOfferPrice, displayOfferStatus } from '../data/agent-workspace.mjs';
import { parseOfferMoneyEntry } from '../shared/offer-money.cjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FAILURE = 'We couldn’t load this offer. Check your connection and try again.';
const CHANGED = 'Your account changed before the offer loaded. Refresh your workspace.';
const text = (value, limit = 500) => typeof value === 'string' ? value.trim().slice(0, limit).replace(/[\uD800-\uDBFF]$/u, '') : '';
const field = (label, value) => ({ label, value: value || 'Not provided' });

export function projectOfferReview(payload, offerId) {
  const offer = payload?.offer;
  if (payload?.offerId !== offerId || !offer || Array.isArray(offer) || offer.id !== offerId) throw new Error(FAILURE);
  const data = offer.offer_data && !Array.isArray(offer.offer_data) ? offer.offer_data : {};
  const address = text(offer.property_address) || text(data.propertyAddress) || text(data.propAddress);
  const currentPrice = parseOfferMoneyEntry(offer.offer_price);
  const legacyPrice = parseOfferMoneyEntry(data.offerPrice);
  const price = currentPrice.valid && !currentPrice.empty && currentPrice.value > 0
    ? currentPrice.value : legacyPrice.valid && !legacyPrice.empty && legacyPrice.value > 0
      ? legacyPrice.value : null;
  const status = displayOfferStatus(offer);
  const storedStatus=String(offer.status||'').trim().toLowerCase();
  const documentId=offer.signwell_document_id||data.signwellDocumentId||data.signwell_document_id||data.signwell?.document_id||data.signwell?.response?.id||data.signwell?.response?.document_id;
  const prepared=!['','draft','generating','generation failed'].includes(storedStatus)&&!!(storedStatus==='generated'||offer.generated_at||data.generatedAt||documentId);
  return {
    id: offerId, address: address || 'Property address not added', status,
    completedPdfAvailable: status === 'Buyer Signatures Complete',
    unsignedPdfAvailable: prepared,
    signingStatusAvailable: typeof documentId==='string'&&!!documentId.trim(),
    sections: [
      { title: 'Buyer', fields: [field('Buyer name', text(offer.buyer_name, 200) || text(data.buyerName, 200)), field('Email', text(offer.buyer_email, 254) || text(data.buyerEmail, 254))] },
      { title: 'Property', fields: [field('Address', address), field('City', text(offer.property_city, 120) || text(data.propCity, 120) || text(data.city, 120)), field('State', text(offer.property_state, 80) || text(data.propState, 80)), field('ZIP code', text(offer.property_zip, 24) || text(data.propZip, 24))] },
      { title: 'Saved terms', fields: [field('Offer price', displayOfferPrice(price)), field('Financing', text(data.financing, 80)), field('Closing date', text(data.closingDate, 10) || text(data.closing_date, 10)), field('Option period', Number.isInteger(data.optionDays) && data.optionDays > 0 && data.optionDays <= 365 ? `${data.optionDays} days` : '')] }
    ]
  };
}

export async function loadAgentOfferDetail(client, userId, offerId, { fetchImpl = fetch, apiUrl = `${HOME_OFFER_FLOW_ORIGIN}/api/admin-dashboard`, timeoutMs = 20_000 } = {}) {
  if (!client?.auth || !UUID.test(userId || '') || !UUID.test(offerId || '')) throw new Error('Sign in again and choose a saved offer.');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TypeError('A positive offer-read timeout is required.');
  const url = new URL(apiUrl);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Offer details require a secure connection.');
  url.search = new URLSearchParams({ scope: 'agent_offer_detail', offer_id: offerId }).toString();
  const controller = new AbortController();
  const deadlineAt = Date.now() + timeoutMs;
  let timer;
  const request = (async () => {
    const currentSession = async () => {
      const { data, error } = await client.auth.getSession();
      if (error || !data?.session?.access_token || !data.session.user?.id) throw sessionExpiredError();
      if (data.session.user.id !== userId) throw accountChangedError(CHANGED);
      return data.session;
    };
    const session = await currentSession();
    const response = await fetchWithSessionRecovery({ fetchImpl, url: url.toString(), accessToken: session.access_token, auth: client.auth, expectedUserId: userId,
      signal: controller.signal, deadlineAt, accountChangedMessage: CHANGED, request: { method: 'GET', headers: { Accept: 'application/json' } } });
    if (response.status === 401) throw sessionExpiredError();
    if (response.status === 404) throw new Error('This offer is no longer available in your account. Return to your offers and refresh.');
    if (!response.ok) throw new Error(FAILURE);
    const detail = projectOfferReview(await response.json(), offerId);
    await currentSession();
    return detail;
  })();
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error('This offer is taking too long to load. Try again.')); }, timeoutMs);
  });
  try { return await Promise.race([request, deadline]); }
  catch (error) {
    if (['account_changed', 'session_expired', 'session_refresh_timeout'].includes(error?.code)) throw error;
    if (error instanceof Error && [FAILURE, 'This offer is no longer available in your account. Return to your offers and refresh.', 'This offer is taking too long to load. Try again.'].includes(error.message)) throw error;
    throw new Error(FAILURE);
  } finally { clearTimeout(timer); }
}
