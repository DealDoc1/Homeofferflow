import { accountChangedError, fetchWithSessionRecovery, sessionExpiredError } from '../auth/session-recovery-fetch.mjs';
import { HOME_OFFER_FLOW_ORIGIN } from '../config/service-origin.mjs';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNCERTAIN = 'We couldn’t confirm the copy. Try again to recover the same draft.';
const CHANGED = 'Your account changed before the copy was confirmed. Return to your offers and refresh.';

export async function duplicateAgentOffer(client, userId, offerId, requestId, { fetchImpl = fetch, apiUrl = `${HOME_OFFER_FLOW_ORIGIN}/api/admin-dashboard`, timeoutMs = 20_000 } = {}) {
  if (![userId, offerId, requestId].every(id => UUID.test(id || ''))) throw new Error('Sign in again and choose an offer to copy.');
  const url = new URL(apiUrl);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Copying offers requires a secure connection.');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TypeError('A positive copy timeout is required.');
  const controller = new AbortController(); let timer;
  const deadlineAt = Date.now() + timeoutMs;
  const operation = (async () => {
    const session = await client.auth.getSession();
    if (session.error || !session.data?.session?.access_token) throw sessionExpiredError();
    if (session.data.session.user?.id !== userId) throw accountChangedError(CHANGED);
    const response = await fetchWithSessionRecovery({ fetchImpl, url: url.toString(), accessToken: session.data.session.access_token,
      auth: client.auth, expectedUserId: userId, signal: controller.signal, deadlineAt, accountChangedMessage: CHANGED,
      request: { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ action: 'duplicate_agent_offer', offerId, requestId }) } });
    if (response.status === 401) throw sessionExpiredError();
    if (response.status === 404) throw new Error('The original offer is no longer available in your account. Refresh your offers.');
    if (!response.ok) throw new Error(UNCERTAIN);
    const result = await response.json();
    if (result?.ok !== true || !UUID.test(result.offer?.id || '') || result.offer.id === offerId || result.offer.copiedFromOfferId !== offerId) throw new Error(UNCERTAIN);
    const current = await client.auth.getSession();
    if (current.error || !current.data?.session?.access_token) throw sessionExpiredError();
    if (current.data.session.user?.id !== userId) throw accountChangedError(CHANGED);
    return { id: result.offer.id, copiedFromOfferId: offerId };
  })();
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error(UNCERTAIN)); }, timeoutMs); });
  try { return await Promise.race([operation, deadline]); }
  catch (error) {
    if (['account_changed', 'session_expired', 'session_refresh_timeout'].includes(error?.code)) throw error;
    if (error?.message === 'The original offer is no longer available in your account. Refresh your offers.') throw error;
    throw new Error(UNCERTAIN);
  } finally { clearTimeout(timer); }
}

export function createNativeOfferDuplicator({ storage, createRequestId, copyOffer }) {
  const pending = new Map(), confirmed = new Map(), acknowledging = new Map();
  const duplicator = {
    duplicate({ userId, offerId, isCurrent = () => true }) {
      if (![userId, offerId].every(id => UUID.test(id || ''))) return Promise.reject(new Error('Choose a valid offer.'));
      const key = `hof.copy.${userId}.${offerId}`;
      if (acknowledging.has(key)) return acknowledging.get(key).then(() => duplicator.duplicate({userId,offerId,isCurrent}));
      if (pending.has(key)) return pending.get(key);
      const operation = Promise.resolve().then(async () => {
        if(!isCurrent())throw accountChangedError(CHANGED);
        let requestId;
        try {
          requestId = await storage.getItem(key);
          if (!requestId) {
            requestId = createRequestId();
            if (!UUID.test(requestId || '')) throw new Error();
            await storage.setItem(key, requestId);
          }
          if (!UUID.test(requestId)) throw new Error();
        } catch { throw new Error('The copy request could not be saved securely. No new copy was started.'); }
        if (!isCurrent()) throw accountChangedError(CHANGED);
        const copy = await copyOffer(userId, offerId, requestId);
        if (!UUID.test(copy?.id || '') || copy.id === offerId || copy.copiedFromOfferId !== offerId) throw new Error(UNCERTAIN);
        if (!isCurrent()) throw accountChangedError(CHANGED);
        // An API receipt is not a visible copied offer. Keep restart recovery
        // until the exact owned detail has loaded and its screen has laid out.
        confirmed.set(key,{requestId,copyId:copy.id});
        return copy;
      }).finally(() => { if (pending.get(key) === operation) pending.delete(key); });
      pending.set(key, operation);
      return operation;
    },
    acknowledgeVisible({userId,offerId,copyId,isCurrent=()=>true}) {
      if (![userId,offerId,copyId].every(id=>UUID.test(id||'')) || offerId===copyId) return Promise.resolve(false);
      const key=`hof.copy.${userId}.${offerId}`;
      if (acknowledging.has(key)) return acknowledging.get(key);
      const operation=(async()=>{
        try {
          if(pending.has(key))await pending.get(key);
          if(!isCurrent())return false;
          const receipt=confirmed.get(key);
          if(!receipt||receipt.copyId!==copyId)return false;
          const saved=await storage.getItem(key);
          if(!isCurrent()||confirmed.get(key)!==receipt||saved!==receipt.requestId)return false;
          // This noncancellable removal is serialized before another duplicate.
          // It is authorized only by the already-visible, exact owned copy.
          await storage.removeItem(key);
          if(await storage.getItem(key)!==null)return false;
          if(confirmed.get(key)===receipt)confirmed.delete(key);
          return true;
        } catch {return false;}
      })().finally(()=>{if(acknowledging.get(key)===operation)acknowledging.delete(key);});
      acknowledging.set(key,operation);return operation;
    }
  };
  return duplicator;
}
