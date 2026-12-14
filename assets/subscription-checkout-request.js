(function (root) {
  'use strict';
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const prompt = 'An unfinished checkout is open for different plan details. Close that checkout and continue with your new selection? You will review the new plan in Stripe before subscribing.';
  const error = () => new Error('Please try checkout again with the same plan to check its status.');
  const recovery = value => value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).sort().join(',') === 'canReplace,intentId,version'
    && value.version === 1 && value.canReplace === true
    && typeof value.intentId === 'string' && uuid.test(value.intentId)
    && value.intentId !== '00000000-0000-0000-0000-000000000000';
  const active = (isCurrent, signal) => !signal?.aborted && isCurrent() === true;
  function usable(data) {
    try {
      const value = data?.url;
      if (typeof value !== 'string' || !value || value.length > 16384 || /[\x00-\x20\x7f\\]/.test(value)) return false;
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname === 'checkout.stripe.com'
        && !url.username && !url.password && (!url.port || url.port === '443');
    } catch (_) { return false; }
  }
  root.hofRequestSubscriptionCheckout = async function ({payload, send, isCurrent, signal, confirm = message => root.confirm(message)}) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)
        || typeof send !== 'function' || typeof isCurrent !== 'function') throw error();
    const original = {...payload};
    // Replacement consent is collected here, never inherited from a prior attempt.
    delete original.replacePendingCheckout;
    delete original.pendingCheckoutIntentId;
    async function once(body) {
      if (!active(isCurrent, signal)) throw error();
      let response, data;
      try { response = await send({...body}); data = await response.json(); }
      catch (_) { throw error(); }
      if (!active(isCurrent, signal)) throw error();
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw error();
      return {response, data};
    }
    let result = await once(original);
    if (result.response.status === 409 && recovery(result.data.checkoutRecovery)) {
      if (!active(isCurrent, signal)) throw error();
      const accepted = await confirm(prompt);
      if (!active(isCurrent, signal)) throw error();
      if (accepted !== true) return {cancelled:true};
      // This second request follows this explicit confirmation. A failed reply is
      // never automatically repeated and a second conflict never prompts in a loop.
      result = await once({...original, replacePendingCheckout:true,
        pendingCheckoutIntentId:result.data.checkoutRecovery.intentId});
    }
    if (result.response.ok !== true || result.data.error) {
      throw new Error(typeof result.data.error === 'string' ? result.data.error : error().message);
    }
    if (!usable(result.data)) throw error();
    return result.data;
  };
})(typeof window !== 'undefined' ? window : globalThis);
