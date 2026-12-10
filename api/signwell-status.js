const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SIGNWELL_API_KEY = process.env.SIGNWELL_API_KEY || '';
function json(res, status, payload) {
  res.status(status).json(payload);
}

async function verifyUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';

  if (!token) throw Object.assign(new Error('Missing auth token.'), {statusCode: 401});
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Missing Supabase environment variables.');
  }

  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: SUPABASE_SERVICE_ROLE_KEY
    }
  });

  const user = await response.json().catch(() => ({}));

  if (!response.ok || !user.id || !user.email) {
    const statusCode = response.ok || [401, 403].includes(response.status) ? 401 : 503;
    throw Object.assign(new Error('Could not verify signed-in user.'), {statusCode});
  }

  return {
    id: user.id,
    email: String(user.email || '').toLowerCase()
  };
}

async function supabaseRequest(path, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  const text = await response.text().catch(() => '');
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(`Supabase request failed ${response.status}: ${text.slice(0, 1000)}`);
  }

  return data;
}

function parseJsonObject(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  if (typeof value !== 'string') return {};

  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

function cleanStatusLabel(status) {
  const compact = String(status || '').trim().toLowerCase().replace(/[_\s-]+/g, ' ')
    .replace(/^document /, '');
  // Exact aliases only: "unsigned", "not sent" and unknown future values
  // must never inherit a successful state from a substring match.
  if (['buyer signatures complete', 'completed', 'complete'].includes(compact)) return 'Buyer Signatures Complete';
  if (['sent', 'shared', 'awaiting buyer signature', 'awaiting signature', 'awaiting signatures'].includes(compact)) return 'Awaiting Buyer Signature';
  if (compact === 'viewed') return 'Viewed';
  // SignWell's document_signed event concerns one signer, not the packet.
  if (['signed', 'in progress', 'partial', 'partially signed'].includes(compact)) return 'Partially Signed';
  if (compact === 'declined') return 'Declined';
  if (compact === 'expired') return 'Expired';
  if (['canceled', 'cancelled'].includes(compact)) return 'Cancelled';
  if (compact === 'bounced') return 'Bounced';
  if (compact === 'error') return 'Error';
  if (['draft', 'created', 'generated', 'saved', 'draft not sent'].includes(compact)) return 'Draft - not sent';
  return '';
}

function safeMainOfferStatus(signwellStatus) {
  const clean = cleanStatusLabel(signwellStatus);

  // IMPORTANT:
  // hof_offers.status has a database constraint.
  // Keep detailed signature status in signwell_status.
  // Keep status limited to safer existing workflow values.
  if (clean === 'Buyer Signatures Complete') return 'Signed';
  if (clean === 'Partially Signed') return 'Partially Signed';
  if (clean === 'Awaiting Buyer Signature') return 'Sent for Signature';
  if (clean === 'Viewed') return 'Buyer Viewed';
  if (clean === 'Declined' || clean === 'Cancelled') return 'Rejected';
  if (clean === 'Expired') return 'Expired';

  return 'Generated';
}

function extractDocumentStatus(document = {}) {
  const rawStatus =
    document.status ||
    document.document_status ||
    document.state ||
    document.data?.status ||
    document.data?.document_status ||
    '';

  if (String(rawStatus).trim().toLowerCase() === 'pending') {
    // Pending also occurs before dispatch (for example, provider spam holds).
    // Require actual recipient progress, never a generated signing URL.
    const progressed = extractRecipientStatuses(document, true).some(recipient => {
      const role = String(recipient.role || '').trim().toLowerCase().replace(/[_\s-]+/g, ' ');
      return !['cc', 'copy', 'carbon copy', 'copy only', 'cc only'].includes(role) &&
        ['viewed', 'signed', 'completed', 'complete'].includes(String(recipient.status || '').trim().toLowerCase());
    });
    return progressed ? 'Partially Signed' : '';
  }
  return cleanStatusLabel(rawStatus);
}

function extractRecipientStatuses(document = {}, preferPopulated = false) {
  const recipientSources = [
    document.recipients,
    document.signers,
    document.participants,
    document.data?.recipients,
    document.data?.signers,
    document.data?.participants
  ];

  const recipients = recipientSources.find((arr) => Array.isArray(arr) && (!preferPopulated || arr.length > 0)) || [];

  return recipients.map((r) => ({
    name: r.name || r.recipient_name || r.full_name || r.first_name || '',
    email: r.email || r.recipient_email || '',
    role: r.role || r.recipient_type || '',
    status: r.status || r.signing_status || r.recipient_status || '',
    completed_at: r.completed_at || r.signed_at || r.finished_at || null,
    viewed_at: r.viewed_at || null
  }));
}

function summarizeSignerProgress(document) {
  const signers = extractRecipientStatuses(document, true).filter(recipient => {
    const role = String(recipient.role || '').trim().toLowerCase().replace(/[_\s-]+/g, ' ');
    return !['cc', 'copy', 'carbon copy', 'copy only', 'cc only'].includes(role);
  });
  if (!signers.length) return null;
  const completed = signers.filter(recipient => {
    const status = String(recipient.status || '').trim().toLowerCase();
    return Boolean(recipient.completed_at) || ['signed', 'complete', 'completed', 'finished'].includes(status);
  }).length;
  return {completed, total: signers.length};
}

function deriveStatus(document = {}) {
  const docStatus = extractDocumentStatus(document);
  const recipients = extractRecipientStatuses(document);

  if (docStatus) return docStatus;

  // A present but unrecognized document state is not permission to infer
  // completion from an incomplete recipient list or overwrite saved state.
  if (document.status || document.document_status || document.state || document.data?.status || document.data?.document_status) {
    throw new Error('The signing service returned an unrecognized status. Your saved status has not changed.');
  }

  if (recipients.length) {
    const rows = recipients.filter((r) => !['cc', 'copy', 'carbon copy'].includes(String(r.role || '').trim().toLowerCase()));
    const statuses = rows.map((r) => cleanStatusLabel(r.status));

    // Recipient progress is useful, but only a document-level completion
    // confirms finalization and permits downloading the completed packet.
    if (statuses.some((s) => s === 'Buyer Signatures Complete' || s === 'Partially Signed')) {
      return 'Partially Signed';
    }

    if (statuses.some((s) => s === 'Viewed')) {
      return 'Viewed';
    }
    if (statuses.some((s) => s === 'Awaiting Buyer Signature')) {
      return 'Awaiting Buyer Signature';
    }
  }

  throw new Error('The signing service did not confirm the document status. Your saved status has not changed.');
}

async function getOfferForUser(offerId, user) {
  if (!offerId) throw new Error('Missing offerId.');

  // Signing-status refresh is an agent workspace operation, never an admin
  // override. Restrict both the lookup and the later write to the verified
  // offer owner so an administrator cannot probe or update another account's
  // packet from a guessed ID.
  const filters = [
    `id=eq.${encodeURIComponent(offerId)}`,
    `user_id=eq.${encodeURIComponent(user.id)}`,
    'deleted_at=is.null',
    'select=id,user_id,signwell_document_id,offer_data,status,last_updated,signwell_status'
  ];

  const rows = await supabaseRequest(`hof_offers?${filters.join('&')}`, {
    method: 'GET'
  });

  const offer = Array.isArray(rows) ? rows[0] : null;

  if (!offer) {
    throw new Error('Offer not found or access denied.');
  }

  return offer;
}

async function getStandaloneAgreementForUser(agreementId, user) {
  if (!agreementId) throw new Error('Missing agreement ID.');

  // Standalone TXR packets are owned by the preparing agent. Preserve that
  // boundary for a manual provider refresh just as we do for offer packets.
  const rows = await supabaseRequest(
    `hof_standalone_agreements?id=eq.${encodeURIComponent(agreementId)}&agent_user_id=eq.${encodeURIComponent(user.id)}&select=id,agent_user_id,signwell_document_id,agreement_data,status,updated_at,signed_at`,
    { method: 'GET' }
  );
  const agreement = Array.isArray(rows) ? rows[0] : null;
  if (!agreement) throw new Error('Agreement not found or access denied.');
  return agreement;
}

async function getSellerDisclosureForUser(draftId, user, forPurchase = false) {
  if (!draftId) throw new Error('Missing seller disclosure ID.');

  // A seller disclosure remains private to the agent who prepared it. Keep
  // status refreshes and signed-PDF downloads scoped to that same owner.
  const rows = await supabaseRequest(
    `hof_seller_disclosure_drafts?id=eq.${encodeURIComponent(draftId)}&agent_user_id=eq.${encodeURIComponent(user.id)}&select=id,agent_user_id,signwell_document_id,status,signwell_status,sent_at,signed_at,updated_at${forPurchase ? ',property_address,buyer_names,disclosure_source_revision,water_source_id,water_source_revision' : ''}`,
    { method: 'GET' }
  );
  const draft = Array.isArray(rows) ? rows[0] : null;
  if (!draft) throw new Error('Seller disclosure not found or access denied.');
  return draft;
}

async function getCustomDocumentPackageForUser(packageId, user) {
  if (!packageId) throw new Error('Missing custom package ID.');
  const rows = await supabaseRequest(
    `hof_custom_document_packages?id=eq.${encodeURIComponent(packageId)}&agent_user_id=eq.${encodeURIComponent(user.id)}&select=id,agent_user_id,signwell_document_id,status,signwell_status,updated_at,sent_at,signed_at`,
    { method: 'GET' }
  );
  const packet = Array.isArray(rows) ? rows[0] : null;
  if (!packet) throw new Error('Custom document package not found or access denied.');
  return packet;
}

function disclosurePropertyMatches(saved, offer = {}) {
  const normalize = value => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, ' ').trim();
  const address = String(offer.address || '').trim();
  const full = [address, offer.city, offer.state || 'TX', offer.zip].filter(Boolean).join(' ');
  return Boolean(address && normalize(saved) && [normalize(address), normalize(full)].includes(normalize(saved)));
}

async function preparePurchaseDisclosure(draft, document, offer) {
  if (!disclosurePropertyMatches(draft.property_address, offer)) {
    throw new Error('Choose a signed disclosure for this property. You can continue the offer without adding one.');
  }
  if (!Array.isArray(draft.buyer_names) || draft.buyer_names.length) {
    throw new Error('Choose a disclosure signed by the seller only. This copy already includes buyer acknowledgments.');
  }
  const metadata = document.metadata || {};
  if (document.test_mode !== false || String(metadata.seller_disclosure_draft_id || '') !== String(draft.id)
      || metadata.form_code !== 'TREC-55-1' || draft.disclosure_source_revision !== '05-04-2026'
      || (draft.water_source_id && draft.water_source_revision !== '05-04-2026')) {
    throw new Error('This copy needs a document review before automatic buyer acknowledgments can be added. You can still download and attach it yourself.');
  }
  const pdf = await getCompletedSignWellPdf(draft.signwell_document_id);
  if (pdf.length > 2 * 1024 * 1024 || pdf.subarray(0, 4).toString() !== '%PDF') {
    throw new Error('This signed PDF cannot be added automatically. Download it to review its format and size.');
  }
  return {name:`Seller-disclosure-${draft.id}.pdf`, type:'seller_disclosure', size:pdf.length,
    mimeType:'application/pdf', base64:pdf.toString('base64'),
    homeOfferFlowDisclosureReceipt:{sourceDisclosureId:draft.id, propertyAddress:draft.property_address,
      sourceRevision:draft.disclosure_source_revision, hasWaterRights:Boolean(draft.water_source_id),
      renderRevision:'seller-disclosure-date-fit-2026-10-16-v4',
      sha256:require('node:crypto').createHash('sha256').update(pdf).digest('hex')}};
}

async function getSignWellDocument(documentId) {
  if (!SIGNWELL_API_KEY) throw new Error('Missing SIGNWELL_API_KEY.');
  if (!documentId) throw new Error('Missing SignWell document id.');

  const response = await fetch(`https://www.signwell.com/api/v1/documents/${encodeURIComponent(documentId)}`, {
    method: 'GET',
    headers: {
      'X-Api-Key': SIGNWELL_API_KEY,
      'Content-Type': 'application/json'
    }
  });

  if (!response.ok) {
    const error = new Error('We couldn’t load the signature status right now. Please try again.');
    error.statusCode = 502;
    throw error;
  }

  try {
    const text = await response.text().catch(() => '');
    return text ? JSON.parse(text) : {};
  } catch (_) {
    const error = new Error('The signing service returned an unreadable status. Your saved status has not changed. Please try again.');
    error.statusCode = 502;
    throw error;
  }
}

async function getCompletedSignWellPdf(documentId) {
  if (!SIGNWELL_API_KEY) throw new Error('Missing SIGNWELL_API_KEY.');
  const response = await fetch(
    `https://www.signwell.com/api/v1/documents/${encodeURIComponent(documentId)}/completed_pdf?audit_page=true&file_format=pdf`,
    { method: 'GET', headers: { 'X-Api-Key': SIGNWELL_API_KEY } }
  );
  if (!response.ok) {
    const error = new Error('The completed document is not ready to download. Refresh its status and try again.');
    error.statusCode = 502;
    throw error;
  }
  return Buffer.from(await response.arrayBuffer());
}

async function updateOfferStatus(offer, status, documentId, document, user) {
  const now = new Date().toISOString();
  const offerData = parseJsonObject(offer.offer_data);
  const recipientStatuses = extractRecipientStatuses(document);
  const cleanSignwellStatus = cleanStatusLabel(status);
  const providerMainStatus = safeMainOfferStatus(cleanSignwellStatus);
  const mainStatus = ['Submitted', 'Accepted', 'Deleted'].includes(offer.status)
    ? offer.status : providerMainStatus;

  const updatedOfferData = {
    ...offerData,
    signwellStatus: cleanSignwellStatus,
    signwellDocumentId: documentId,
    signwellLastStatusRefresh: now,
    signwellRecipientStatuses: recipientStatuses
  };

  const updateRows = await supabaseRequest(
    `hof_offers?id=eq.${encodeURIComponent(offer.id)}&user_id=eq.${encodeURIComponent(user.id)}${offerRefreshGuard(offer, providerMainStatus, offerData.transactionTracking?.updatedAt)}&select=id,user_id,signwell_document_id,signwell_status,status,last_updated`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        signwell_status: cleanSignwellStatus,
        status: mainStatus,
        offer_data: updatedOfferData,
        last_updated: now
      })
    }
  );

  const updated = confirmSignatureRefresh(updateRows, offer);
  await supabaseRequest('hof_offer_events', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      offer_id: offer.id,
      user_id: offer.user_id || user.id,
      event_type: 'signwell_status_refresh',
      status: cleanSignwellStatus,
      message: 'SignWell status manually refreshed from API.',
      metadata: {
        signwell_document_id: documentId,
        refreshed_by: user.email,
        recipient_statuses: recipientStatuses,
        signwell_status: document.status || document.document_status || null,
        main_status_saved: mainStatus
      },
      created_at: now
    })
  });

  return updated;
}

function offerRefreshGuard(offer, nextStatus, timelineRevision) {
  if (!offer.status) throw new Error('Your offer needs a fresh status check.');
  if ((['Signed', 'Buyer Signed', 'Buyer Signatures Complete'].includes(offer.status) && nextStatus !== 'Signed') ||
      (['Rejected', 'Expired'].includes(offer.status) && nextStatus !== offer.status)) {
    throw new Error('This request needs a fresh status check. Your saved document has not changed.');
  }
  // Saving a contract timeline changes its own revision without advancing last_updated.
  const timelineField = encodeURIComponent('offer_data->transactionTracking->>updatedAt');
  const timelineFilter = timelineRevision == null ? 'is.null' : 'eq.' + encodeURIComponent(timelineRevision);
  return '&' + timelineField + '=' + timelineFilter +
    '&status=eq.' + encodeURIComponent(offer.status) +
    (offer.last_updated ? '&last_updated=eq.' + encodeURIComponent(offer.last_updated) : '&last_updated=is.null') +
    (offer.signwell_document_id ? '&signwell_document_id=eq.' + encodeURIComponent(offer.signwell_document_id) : '&signwell_document_id=is.null');
}

function safeStandaloneStatus(signwellStatus) {
  const clean = cleanStatusLabel(signwellStatus);
  if (clean === 'Draft - not sent') return 'draft';
  if (clean === 'Buyer Signatures Complete') return 'signed';
  if (clean === 'Declined' || clean === 'Expired' || clean === 'Cancelled') return 'void';
  return 'sent';
}

function signatureRefreshGuard(packet, nextStatus) {
  if (!packet.updated_at || !packet.status || !packet.signwell_document_id ||
      (['signed', 'void'].includes(packet.status) && packet.status !== nextStatus)) {
    throw new Error('This request needs a fresh status check. Your saved document has not changed.');
  }
  return '&signwell_document_id=eq.' + encodeURIComponent(packet.signwell_document_id) +
    '&updated_at=eq.' + encodeURIComponent(packet.updated_at) +
    '&status=eq.' + encodeURIComponent(packet.status);
}

function confirmSignatureRefresh(rows, packet) {
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0].id !== packet.id) {
    const error = new Error('This document changed while its status was being checked. Refresh again to see the latest status.');
    error.statusCode = 409;
    throw error;
  }
  return rows[0];
}

async function updateStandaloneAgreementStatus(agreement, status, documentId, document, user) {
  const now = new Date().toISOString();
  const cleanSignwellStatus = cleanStatusLabel(status);
  const agreementStatus = safeStandaloneStatus(cleanSignwellStatus);
  const agreementData = parseJsonObject(agreement.agreement_data);
  const updatedAgreementData = {
    ...agreementData,
    signwellStatus: cleanSignwellStatus,
    signwellDocumentId: documentId,
    signwellLastStatusRefresh: now
  };
  const updatePayload = {
    signwell_status: cleanSignwellStatus,
    status: agreementStatus,
    agreement_data: updatedAgreementData,
    updated_at: now
  };
  if (agreementStatus === 'signed' && !agreement.signed_at) updatePayload.signed_at = now;

  const updateRows = await supabaseRequest(
    `hof_standalone_agreements?id=eq.${encodeURIComponent(agreement.id)}&agent_user_id=eq.${encodeURIComponent(user.id)}${signatureRefreshGuard(agreement, agreementStatus)}&select=id,agent_user_id,signwell_document_id,signwell_status,status,updated_at,signed_at`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(updatePayload)
    }
  );

  const updated = confirmSignatureRefresh(updateRows, agreement);
  await supabaseRequest('hof_offer_events', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      offer_id: null,
      user_id: agreement.agent_user_id || user.id,
      event_type: 'signwell_standalone_status_refresh',
      status: cleanSignwellStatus,
      message: 'Standalone agreement SignWell status manually refreshed from API.',
      metadata: { signwell_document_id: documentId, signwell_status: document.status || document.document_status || null },
      created_at: now
    })
  });

  return updated;
}

function safeSellerDisclosureStatus(signwellStatus) {
  const clean = cleanStatusLabel(signwellStatus);
  if (clean === 'Draft - not sent') return 'draft';
  if (clean === 'Buyer Signatures Complete') return 'signed';
  if (clean === 'Declined' || clean === 'Expired' || clean === 'Cancelled') return 'void';
  return 'sent';
}

async function updateSellerDisclosureStatus(draft, status, documentId, user) {
  const now = new Date().toISOString();
  const cleanSignwellStatus = cleanStatusLabel(status);
  const draftStatus = safeSellerDisclosureStatus(cleanSignwellStatus);
  const updatePayload = {
    signwell_status: cleanSignwellStatus,
    status: draftStatus,
    updated_at: now
  };
  if (draftStatus === 'signed' && !draft.signed_at) updatePayload.signed_at = now;

  const updateRows = await supabaseRequest(
    `hof_seller_disclosure_drafts?id=eq.${encodeURIComponent(draft.id)}&agent_user_id=eq.${encodeURIComponent(user.id)}${signatureRefreshGuard(draft, draftStatus)}&select=id,agent_user_id,signwell_document_id,status,signwell_status,sent_at,signed_at,updated_at`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(updatePayload)
    }
  );

  return confirmSignatureRefresh(updateRows, draft);
}

async function updateCustomDocumentPackageStatus(packet, status, documentId, user) {
  const now = new Date().toISOString();
  const cleanSignwellStatus = cleanStatusLabel(status);
  const packageStatus = safeStandaloneStatus(cleanSignwellStatus);
  const updatePayload = {
    signwell_status: cleanSignwellStatus,
    status: packageStatus,
    updated_at: now
  };
  if (['sent', 'signed'].includes(packageStatus) && !packet.sent_at) updatePayload.sent_at = now;
  if (packageStatus === 'signed' && !packet.signed_at) updatePayload.signed_at = now;

  const updateRows = await supabaseRequest(
    `hof_custom_document_packages?id=eq.${encodeURIComponent(packet.id)}&agent_user_id=eq.${encodeURIComponent(user.id)}${signatureRefreshGuard(packet, packageStatus)}&select=id,agent_user_id,signwell_status,status,updated_at,sent_at,signed_at`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(updatePayload)
    }
  );
  return confirmSignatureRefresh(updateRows, packet);
}

module.exports = async (req, res) => {
  res.setHeader?.('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') {
    return json(res, 405, { error: 'Method not allowed' });
  }

  let compactResponse = false;
  try {
    const body =
      typeof req.body === 'object' && req.body
        ? req.body
        : JSON.parse(req.body || '{}');

    compactResponse = body?.responseShape === 'status_only';
    const user = await verifyUser(req);
    const offerId = body.offerId || body.offer_id || '';
    const agreementId = body.agreementId || body.agreement_id || '';
    const sellerDisclosureId = body.sellerDisclosureId || body.seller_disclosure_id || '';
    const customDocumentPackageId = body.customDocumentPackageId || body.custom_document_package_id || '';
    const downloadCompletedPdf = body.action === 'download_completed_pdf';
    const preparePurchase = body.action === 'prepare_purchase_disclosure';
    const requestedPackets = [offerId, agreementId, sellerDisclosureId, customDocumentPackageId].filter(Boolean);
    if (!requestedPackets.length) throw new Error('Missing packet ID.');
    if (requestedPackets.length > 1) throw new Error('Choose one packet to refresh.');

    const isStandaloneAgreement = Boolean(agreementId);
    const isSellerDisclosure = Boolean(sellerDisclosureId);
    const isCustomDocumentPackage = Boolean(customDocumentPackageId);
    if (compactResponse && (!offerId || downloadCompletedPdf || preparePurchase)) {
      throw new Error('Choose an offer to check signing status.');
    }
    if (preparePurchase && !isSellerDisclosure) throw new Error('Choose a signed seller disclosure.');
    if (isCustomDocumentPackage && body.action && !['refresh_status', 'download_completed_pdf'].includes(body.action)) {
      throw new Error('Choose a valid custom package status action.');
    }
    const packet = isSellerDisclosure
      ? await getSellerDisclosureForUser(sellerDisclosureId, user, preparePurchase)
      : isStandaloneAgreement
        ? await getStandaloneAgreementForUser(agreementId, user)
        : isCustomDocumentPackage
          ? await getCustomDocumentPackageForUser(customDocumentPackageId, user)
          : await getOfferForUser(offerId, user);
    const packetData = isSellerDisclosure || isCustomDocumentPackage
      ? {}
      : parseJsonObject(isStandaloneAgreement ? packet.agreement_data : packet.offer_data);

    const documentId =
      packet.signwell_document_id ||
      packetData.signwellDocumentId ||
      packetData.signwell_document_id ||
      packetData.signwell?.document_id ||
      packetData.signwell?.response?.id ||
      packetData.signwell?.response?.document_id ||
      '';

    if (!documentId) {
      throw new Error('This packet does not have a SignWell document ID.');
    }

    const document = await getSignWellDocument(documentId);
    const status = deriveStatus(document);
    if (downloadCompletedPdf || preparePurchase) {
      if (cleanStatusLabel(status) !== 'Buyer Signatures Complete') {
        throw new Error('The completed PDF is available after every recipient finishes signing.');
      }
      if (preparePurchase) {
        const attachment = await preparePurchaseDisclosure(packet, document, body.property);
        res.setHeader('Cache-Control', 'private, no-store');
        return json(res, 200, {ok:true, attachment});
      }
      const pdf = await getCompletedSignWellPdf(documentId);
      res.setHeader('Content-Type', 'application/pdf');
      const filename = isSellerDisclosure ? 'homeofferflow-signed-seller-disclosure.pdf'
        : isCustomDocumentPackage ? 'homeofferflow-completed-custom-document-package.pdf'
          : 'homeofferflow-completed-signwell-packet.pdf';
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).send(pdf);
    }
    const updatedPacket = isSellerDisclosure
      ? await updateSellerDisclosureStatus(packet, status, documentId, user)
      : isStandaloneAgreement
        ? await updateStandaloneAgreementStatus(packet, status, documentId, document, user)
        : isCustomDocumentPackage
          ? await updateCustomDocumentPackageStatus(packet, status, documentId, user)
          : await updateOfferStatus(packet, status, documentId, document, user);

    if (compactResponse) {
      const currentStatus = cleanStatusLabel(status);
      const savedStatus = String(packet.signwell_status || '').trim().toLowerCase();
      return json(res, 200, {
        ok: true,
        offerId: packet.id,
        status: currentStatus,
        emailDeliveryBounced: currentStatus === 'Bounced' || ['bounced', 'email delivery bounced'].includes(savedStatus),
        signerProgress: summarizeSignerProgress(document)
      });
    }

    return json(res, 200, {
      ok: true,
      offerId: isStandaloneAgreement || isSellerDisclosure || isCustomDocumentPackage ? null : packet.id,
      agreementId: isStandaloneAgreement ? packet.id : null,
      sellerDisclosureId: isSellerDisclosure ? packet.id : null,
      customDocumentPackageId: isCustomDocumentPackage ? packet.id : null,
      documentId: isCustomDocumentPackage ? null : documentId,
      status: cleanStatusLabel(status),
      updatedOffer: isStandaloneAgreement || isSellerDisclosure || isCustomDocumentPackage ? null : updatedPacket,
      updatedAgreement: isStandaloneAgreement ? updatedPacket : null,
      updatedSellerDisclosure: isSellerDisclosure ? updatedPacket : null,
      updatedCustomDocumentPackage: isCustomDocumentPackage ? updatedPacket : null,
      signwellStatusRaw: document.status || document.document_status || null,
      recipientStatuses: extractRecipientStatuses(document)
    });
  } catch (err) {
    if (compactResponse) {
      const statusCode = [401, 409, 503].includes(err?.statusCode) ? err.statusCode : 400;
      const error = statusCode === 401
        ? 'Sign in again before refreshing signing status.'
        : 'We couldn’t confirm the latest signing status. Refresh this card and try again.';
      return json(res, statusCode, {error});
    }
    console.error('SignWell status refresh failed:', err);
    return json(res, [401, 409, 502, 503].includes(err?.statusCode) ? err.statusCode : 400, {
      error: err?.message || 'SignWell status refresh failed.'
    });
  }
};
