import { normalizeOfferMoney, parseOfferMoneyEntry } from '../shared/offer-money.cjs';
import { accountChangedError, refreshAccessTokenForUser } from '../auth/session-recovery-fetch.mjs';
import { HOME_OFFER_FLOW_ORIGIN } from '../config/service-origin.mjs';
const API_BASE_URL = HOME_OFFER_FLOW_ORIGIN;
export const DRAFT_SAVE_TIMEOUT_MS = 20_000;
export const MAX_BUYER_NAME_LENGTH = 180;

function draftError(message, code, status) {
  const error = new Error(message);
  if (code) error.code = code;
  if (status) error.status = status;
  return error;
}

function parseDraftPriceEntry(value, { allowIncomplete = false } = {}) {
  const parsed = parseOfferMoneyEntry(value, { allowIncomplete });
  return parsed.valid ? { empty: parsed.empty, digits: parsed.digits } : null;
}

function normalizeDraft(offer) {
  const buyerName = String(offer?.buyer_name ?? offer?.buyerName ?? '').trim();
  const hasCoBuyerName = !!offer && ('buyer2_name' in offer || 'buyer2Name' in offer);
  const coBuyerName = String(offer?.buyer2_name ?? offer?.buyer2Name ?? '').trim();
  const priceEntry = String(offer?.offer_price ?? offer?.offerPrice ?? '').trim();
  const parsedPrice = normalizeOfferMoney(priceEntry, { positive: true });
  const numericPrice = parsedPrice.valid ? parsedPrice.value : null;
  if (!buyerName) throw draftError('Enter the buyer name to save this draft.', 'invalid_draft');
  if (buyerName.length > MAX_BUYER_NAME_LENGTH) {
    throw draftError(`Keep the buyer name to ${MAX_BUYER_NAME_LENGTH} characters or fewer.`, 'invalid_draft');
  }
  if (coBuyerName.length > MAX_BUYER_NAME_LENGTH) {
    throw draftError(`Keep the co-buyer name to ${MAX_BUYER_NAME_LENGTH} characters or fewer.`, 'invalid_draft');
  }
  if (priceEntry && !parsedPrice.valid) {
    throw draftError('Enter an offer price greater than $0, or leave it blank.', 'invalid_draft');
  }
  return {
    buyer_name: buyerName,
    ...(hasCoBuyerName ? { buyer2_name: coBuyerName } : {}),
    offer_price: numericPrice
  };
}

export async function saveOfferDraft({ accessToken, offer, offerId = offer?.id || null, expectedLastUpdated, clientRequestId = '', fetchImpl = globalThis.fetch, apiBaseUrl = API_BASE_URL, timeoutMs = DRAFT_SAVE_TIMEOUT_MS }) {
  if (!String(accessToken || '').trim()) throw draftError('Sign in again to save this draft.', 'unauthorized');
  if (typeof fetchImpl !== 'function') throw draftError('Draft saving is unavailable on this device.');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TypeError('A positive draft-save timeout is required.');
  const draft = normalizeDraft(offer);
  const body = { offerId: offerId || null, draft };
  if (offerId && expectedLastUpdated !== undefined) body.expectedLastUpdated = expectedLastUpdated ?? null;
  if (!offerId && clientRequestId) body.clientRequestId = clientRequestId;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timeoutId;
  const timedOut = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      controller?.abort();
      reject(draftError('We couldn’t confirm that this draft saved before the request timed out.', 'draft_save_unconfirmed'));
    }, timeoutMs);
  });
  const request = (async () => {
    const response = await fetchImpl(`${String(apiBaseUrl).replace(/\/$/, '')}/api/offer-draft`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify(body),
      ...(controller ? { signal: controller.signal } : {})
    });
    let payload;
    try { payload = await response.json(); } catch (_) {}
    // Preserve HTTP error handling even when an intermediary returns null or
    // another unexpected JSON shape instead of the API response object.
    const result = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
    if (!response.ok) {
      throw draftError(
        result.error || 'We couldn’t save this draft. Check your connection and try again.',
        result.code,
        response.status
      );
    }
    if (!result.draft?.id) throw draftError('We couldn’t confirm that this draft was saved. Try again.');
    return result.draft;
  })();
  try {
    return await Promise.race([request, timedOut]);
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function saveOfferDraftWithSessionRefresh(options) {
  const { auth, expectedUserId, ...draftOptions } = options || {};
  try {
    return await saveOfferDraft(draftOptions);
  } catch (cause) {
    if ((cause?.code !== 'unauthorized' && cause?.status !== 401) || !auth || !expectedUserId) {
      throw cause;
    }

    let refreshedAccessToken = '';
    try {
      refreshedAccessToken = String(await refreshAccessTokenForUser({
        auth,
        expectedUserId,
        accountChangedMessage: 'Your account changed while this draft was open. Switch back to the account that opened it, then try again. Your changes are still in this form.'
      }) || '').trim();
    } catch (refreshError) {
      if (refreshError?.code === 'account_changed') {
        throw accountChangedError('Your account changed while this draft was open. Switch back to the account that opened it, then try again. Your changes are still in this form.');
      }
    }
    if (!refreshedAccessToken) {
      throw draftError('Please sign in again to save this draft. Your changes are still in this form.', 'unauthorized', 401);
    }

    try {
      return await saveOfferDraft({ ...draftOptions, accessToken: refreshedAccessToken });
    } catch (retryError) {
      if (retryError?.code === 'unauthorized' || retryError?.status === 401) {
        throw draftError('Please sign in again to save this draft. Your changes are still in this form.', 'unauthorized', 401);
      }
      throw retryError;
    }
  }
}

export function normalizeNativeDraft(offer) {
  return normalizeDraft(offer);
}

export function formatDraftPriceForEntry(price) {
  if (price == null || String(price).trim() === '') return '';
  const raw = String(price).trim();
  const parsed = parseDraftPriceEntry(raw, { allowIncomplete: true });
  if (!parsed || parsed.empty) return raw;
  const normalized = parsed.digits;
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(normalized);
  if (!match) return raw;
  const whole = match[1].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return match[2] === undefined ? whole : `${whole}.${match[2]}`;
}

export function unformatDraftPriceForEntry(price) {
  const raw = String(price ?? '');
  if (!raw.trim()) return '';
  const parsed = parseDraftPriceEntry(raw, { allowIncomplete: true });
  return parsed && !parsed.empty ? parsed.digits : raw;
}

export function createDraftRequestId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}
