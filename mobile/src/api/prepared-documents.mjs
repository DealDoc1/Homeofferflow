import {readBoundedPrivatePdf} from './bounded-private-pdf.mjs';
import { accountChangedError, fetchWithSessionRecovery, sessionExpiredError } from '../auth/session-recovery-fetch.mjs';
import { HOME_OFFER_FLOW_ORIGIN } from '../config/service-origin.mjs';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HISTORY_ERROR = 'Your saved documents could not be loaded. Try again.';
const SEARCH_VERSION_ERROR = 'Searching all saved forms is not available in this app version yet. You can still filter loaded documents or load older pages.';
const PDF_ERROR = 'This document could not be opened. Refresh your documents and try again.';
const CHANGED = 'Your account changed before the document loaded. Return to your workspace.';
// Match the existing native agreement viewer's five-MiB document limit.
export const MAX_PREPARED_DOCUMENT_PDF_BYTES = 5 * 1024 * 1024;
const erasePdf = value => { if (value instanceof Uint8Array) value.fill(0); };
const readPrivatePdf = (response, signal) => readBoundedPrivatePdf(response, signal, {maxBytes: MAX_PREPARED_DOCUMENT_PDF_BYTES, error: () => new Error(PDF_ERROR)});

const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max).replace(/[\uD800-\uDBFF]$/u, '') : '';

export function projectPreparedDocument(row) {
  if (!row || !UUID.test(row.id || '') || !Array.isArray(row.client_names) || row.client_names.some(value => typeof value !== 'string')) throw new Error(HISTORY_ERROR);
  const status = text(row.signwell_status || row.status, 100).toLowerCase().replace(/[_-]+/g, ' ');
  const completed = ['signed', 'completed', 'complete', 'fully signed', 'buyer signatures complete'].includes(status);
  const draft = ['draft', 'failed'].includes(String(row.status || '').toLowerCase()) && !row.signwell_document_id;
  const label = completed ? 'Signed' : draft ? 'Draft — not sent' : {
    sent: 'Awaiting signatures', viewed: 'Viewed', 'partially signed': 'Partially signed',
    'in progress': 'Awaiting signatures', 'awaiting signature': 'Awaiting signatures',
    'awaiting signatures': 'Awaiting signatures', declined: 'Declined', expired: 'Expired',
    cancelled: 'Cancelled', canceled: 'Cancelled'
  }[status] || 'Status unavailable';
  return { id: row.id, formCode: text(row.form_code, 32) || 'Saved form',
    clientNames: row.client_names.map(name => text(name, 200)).filter(Boolean),
    status: label, pdfKind: completed ? 'completed' : draft ? 'draft' : null,
    updatedAt: text(row.updated_at || row.created_at, 64) };
}

export function filterPreparedDocuments(documents, query) {
  const terms = text(query, 200).toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  return documents.filter(document => {
    const value = `${document.formCode} ${document.clientNames.join(' ')} ${document.status}`.toLocaleLowerCase();
    return terms.every(term => value.includes(term));
  });
}

async function readDocumentResource(client, userId, makeRequest, consume, { fetchImpl = fetch, apiBaseUrl = HOME_OFFER_FLOW_ORIGIN, timeoutMs = 30_000 } = {}, failure) {
  if (!client?.auth || !UUID.test(userId || '')) throw sessionExpiredError();
  const base = new URL(apiBaseUrl);
  if (base.protocol !== 'https:' || base.username || base.password) throw new Error('Documents require a secure connection.');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TypeError('A positive document timeout is required.');
  const controller = new AbortController(); let timer, privateResult;
  const deadlineAt = Date.now() + timeoutMs;
  const currentSession = async () => {
    const { data, error } = await client.auth.getSession();
    if (error || !data?.session?.access_token) throw sessionExpiredError();
    if (data.session.user?.id !== userId) throw accountChangedError(CHANGED);
    return data.session;
  };
  const operation = (async () => {
    const session = await currentSession();
    const { url, request } = makeRequest(base);
    const response = await fetchWithSessionRecovery({ fetchImpl, url: url.toString(), request, accessToken: session.access_token,
      auth: client.auth, expectedUserId: userId, signal: controller.signal, deadlineAt, accountChangedMessage: CHANGED });
    if (response.status === 401) throw sessionExpiredError();
    if (!response.ok) throw new Error(failure);
    const result = await consume(response, controller.signal);
    if (result instanceof Uint8Array) privateResult = result;
    try {
      await currentSession();
      if (controller.signal.aborted || Date.now() >= deadlineAt) throw new Error(failure);
      return result;
    } catch (cause) { erasePdf(result); throw cause; }
  })();
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); erasePdf(privateResult); reject(new Error(failure)); }, timeoutMs); });
  try { return await Promise.race([operation, deadline]); }
  catch (error) {
    if (['account_changed', 'session_expired', 'session_refresh_timeout'].includes(error?.code)) throw error;
    if(error?.code==='document_search_version')throw new Error(SEARCH_VERSION_ERROR);
    throw new Error(failure);
  } finally { clearTimeout(timer); controller.abort(); }
}

export function loadPreparedDocuments(client, userId, offset = 0, options = {}) {
  const search=options.search;
  if(search!==undefined&&(typeof search!=='string'||!search.trim()||search.length>200))throw Error('Search by client name or form number, using up to 200 characters.');
  if (!Number.isInteger(offset) || offset < 0 || offset > 1_000_000) throw new Error('Choose a valid document page.');
  return readDocumentResource(client, userId, base => {
    const url = new URL('/api/admin-dashboard', base);
    url.search = new URLSearchParams({ scope: 'standalone_agreements', offset: String(offset), ...(search!==undefined?{search:search.trim()}: {}) }).toString();
    return { url, request: { method: 'GET', headers: { Accept: 'application/json' } } };
  }, async response => {
    const data = await response.json(); const pagination = data?.pagination;
    if(search!==undefined&&(data?.documentSearchVersion!==1||data.search!==search.trim().normalize('NFC')))throw Object.assign(Error(SEARCH_VERSION_ERROR),{code:'document_search_version'});
    if (!Array.isArray(data?.agreements) || data.agreements.length > 100 || typeof pagination?.hasMore !== 'boolean' ||
      (pagination.hasMore ? !data.agreements.length || pagination.nextOffset !== offset + data.agreements.length || pagination.nextOffset > 1_000_000 : pagination.nextOffset !== null)) throw new Error(HISTORY_ERROR);
    return { documents: data.agreements.map(projectPreparedDocument), hasMore: pagination.hasMore, nextOffset: pagination.nextOffset };
  }, options, HISTORY_ERROR);
}

export function downloadPreparedDocumentPdf(client, userId, document, options) {
  if (!UUID.test(document?.id || '') || !['draft', 'completed'].includes(document.pdfKind)) throw new Error('Choose a draft preview or completed document.');
  return readDocumentResource(client, userId, base => {
    const completed = document.pdfKind === 'completed';
    const url = new URL(completed ? '/api/signwell-status' : '/api/admin-dashboard', base);
    if (!completed) url.search = new URLSearchParams({ preview_agreement: document.id }).toString();
    return { url, request: completed ? { method: 'POST', headers: { Accept: 'application/pdf', 'Content-Type': 'application/json' }, body: JSON.stringify({ agreementId: document.id, action: 'download_completed_pdf' }) } : { method: 'GET', headers: { Accept: 'application/pdf' } } };
  }, readPrivatePdf, options, PDF_ERROR);
}
