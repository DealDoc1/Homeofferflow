const SIGNING_COPY = Object.freeze({
  sent: { title: 'Signature requested', body: 'A document is ready for signing.' },
  pending: { title: 'Signature requested', body: 'A document is ready for signing.' },
  viewed: { title: 'Signing started', body: 'A participant opened a document.' },
  opened: { title: 'Signing started', body: 'A participant opened a document.' },
  partially_signed: { title: 'Signing in progress', body: 'A participant signed; other signatures may still be needed.' },
  partially_buyer_signed: { title: 'Signing in progress', body: 'A participant signed; other signatures may still be needed.' },
  in_progress: { title: 'Signing in progress', body: 'A participant signed; other signatures may still be needed.' },
  signed: { title: 'Document signed', body: 'A participant completed a signature.' },
  complete: { title: 'Signing complete', body: 'All required signatures for this request are complete.' },
  completed: { title: 'Signing complete', body: 'All required signatures for this request are complete.' },
  buyer_signed: { title: 'Signing in progress', body: 'A participant signed; other signatures may still be needed.' },
  buyer_signatures_complete: { title: 'Buyer-side signing complete', body: 'Buyer-side signatures are complete. Confirm seller acceptance separately.' },
  fully_signed: { title: 'Signing complete', body: 'All required signatures for this request are complete.' },
  declined: { title: 'Signature declined', body: 'A participant declined to sign.' },
  rejected: { title: 'Signature declined', body: 'A participant declined to sign.' },
  expired: { title: 'Signature request ended', body: 'A document request expired or was canceled.' },
  canceled: { title: 'Signature request ended', body: 'A document request expired or was canceled.' },
  cancelled: { title: 'Signature request ended', body: 'A document request expired or was canceled.' },
  void: { title: 'Signature request ended', body: 'A document request expired or was canceled.' },
});

/**
 * Build lock-screen-safe copy from a recognized signing state only.
 * Never interpolate names, addresses, IDs, emails, URLs, or provider text.
 */
export function buildSigningNotificationCopy(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return null;
  if (event.type !== 'signing_status' || typeof event.status !== 'string') return null;
  const status = event.status.trim().toLowerCase().replace(/[\s_-]+/g, '_');
  const copy = SIGNING_COPY[status];
  return copy ? { title: copy.title, body: copy.body } : null;
}
