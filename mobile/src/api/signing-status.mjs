import { fetchWithSessionRecovery } from '../auth/session-recovery-fetch.mjs';
import { HOME_OFFER_FLOW_ORIGIN } from '../config/service-origin.mjs';

const API_BASE_URL = HOME_OFFER_FLOW_ORIGIN;
const SIGNING_STATUS_TIMEOUT_MS = 20_000;
const SIGNING_STATUS_TIMEOUT_MESSAGE = 'We couldn’t confirm the latest signing status. Refresh this card before relying on the displayed status.';
const ALLOWED_STATUSES = new Set([
  'Awaiting Buyer Signature', 'Viewed', 'Partially Signed',
  'Buyer Signatures Complete', 'Declined', 'Expired', 'Cancelled',
  'Bounced', 'Error', 'Draft - not sent'
]);

function signingStatusUrl(apiBaseUrl) {
  const base = new URL(apiBaseUrl);
  if (base.protocol !== 'https:') throw new Error('Signing status service must use a secure connection.');
  return new URL('/api/signwell-status', base).toString();
}

function withRequestDeadline(operation, timeoutMs, timeoutMessage = SIGNING_STATUS_TIMEOUT_MESSAGE) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timer;
  const request = Promise.resolve().then(() => operation(controller?.signal));
  const deadline = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      try { controller?.abort(); } catch { /* the race still bounds the wait */ }
      const error = new Error(timeoutMessage);
      error.code = 'signing_status_timeout';
      reject(error);
    }, timeoutMs);
  });
  return Promise.race([request, deadline]).finally(() => clearTimeout(timer));
}

export async function downloadCompletedOfferPdf({ fetchImpl = fetch, accessToken, offerId, apiBaseUrl = API_BASE_URL, timeoutMs = SIGNING_STATUS_TIMEOUT_MS, auth, expectedUserId }) {
  if (typeof fetchImpl !== 'function' || !String(accessToken || '').trim() || !String(offerId || '').trim()) {
    throw new Error('Sign in again before opening the completed offer PDF.');
  }

  const url = signingStatusUrl(apiBaseUrl);
  const requestTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : SIGNING_STATUS_TIMEOUT_MS;
  return withRequestDeadline(async signal => {
    const deadlineAt = Date.now() + requestTimeoutMs;
    let response;
    try {
      response = await fetchWithSessionRecovery({ fetchImpl, url, accessToken, auth, expectedUserId, signal, deadlineAt,
        accountChangedMessage: 'Your account changed before signing status could be confirmed. Refresh your workspace.', request: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerId, action: 'download_completed_pdf' })
      } });
    } catch (error) {
      if (['session_refresh_timeout', 'session_expired', 'account_changed'].includes(error?.code)) throw error;
      throw new Error('We couldn’t open the completed offer PDF. Check your connection and try again.');
    }

    if (response.status === 401) throw new Error('Your session expired. Sign out and sign in again, then retry.');
    if (response.status === 409) throw new Error('The offer changed while its PDF was being prepared. Refresh and try again.');
    if (response.status === 504) throw new Error('The completed offer PDF is taking too long to retrieve. Wait a moment, then try again.');
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result?.error
        ? 'The completed PDF is not available yet. Refresh signing status and try again.'
        : 'We couldn’t open the completed offer PDF. Please try again.');
    }
    if (!String(response.headers?.get?.('content-type') || '').toLowerCase().includes('application/pdf')) {
      throw new Error('The signing service did not return a PDF. Refresh signing status and try again.');
    }

    let bytes;
    try {
      bytes = new Uint8Array(await response.arrayBuffer());
    } catch {
      throw new Error('The completed offer PDF could not be read. Try again.');
    }
    if (bytes.length < 5 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46 || bytes[4] !== 0x2d) {
      throw new Error('The signing service returned an invalid PDF. Please try again.');
    }
    return bytes;
  }, requestTimeoutMs, 'The completed offer PDF is taking too long to open. Refresh signing status and try again.');
}

export async function refreshOfferSignatureStatus({ fetchImpl = fetch, accessToken, offerId, apiBaseUrl = API_BASE_URL, timeoutMs = SIGNING_STATUS_TIMEOUT_MS, auth, expectedUserId }) {
  if (typeof fetchImpl !== 'function' || !String(accessToken || '').trim() || !String(offerId || '').trim()) {
    throw new Error('Sign in again before refreshing signing status.');
  }

  const url = signingStatusUrl(apiBaseUrl);
  const requestTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : SIGNING_STATUS_TIMEOUT_MS;
  return withRequestDeadline(async signal => {
    const deadlineAt = Date.now() + requestTimeoutMs;
    let response;
    try {
      response = await fetchWithSessionRecovery({ fetchImpl, url, accessToken, auth, expectedUserId, signal, deadlineAt,
        accountChangedMessage: 'Your account changed before signing status could be confirmed. Refresh your workspace.', request: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerId, responseShape: 'status_only' })
      } });
    } catch (error) {
      if (['session_refresh_timeout', 'session_expired', 'account_changed'].includes(error?.code)) throw error;
      throw new Error('We couldn’t refresh the signing status. Check your connection and try again.');
    }

    const payload = await response.json().catch(() => ({}));
    const result = payload && typeof payload === 'object' ? payload : {};
    if (response.status === 401) throw new Error('Your session expired. Sign out and sign in again, then retry.');
    if (response.status === 409) throw new Error('This status changed during refresh. Try again.');
    if (!response.ok || result.error || result.ok !== true) {
      throw new Error('We couldn’t refresh the signing status. Please try again.');
    }

    const status = String(result.status || '').trim();
    if (!ALLOWED_STATUSES.has(status)) {
      throw new Error('The latest signing status couldn’t be confirmed. Refresh this card before relying on the displayed status.');
    }
    const progress = result.signerProgress;
    const signerProgress = progress && typeof progress === 'object'
      && Number.isSafeInteger(progress.completed) && Number.isSafeInteger(progress.total)
      && progress.total > 0 && progress.completed >= 0 && progress.completed <= progress.total
      ? { completed: progress.completed, total: progress.total }
      : null;
    return { status, emailDeliveryBounced: result.emailDeliveryBounced === true, signerProgress };
  }, requestTimeoutMs);
}
