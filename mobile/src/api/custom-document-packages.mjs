import {readBoundedPrivatePdf} from './bounded-private-pdf.mjs';
import {accountChangedError, fetchWithSessionRecovery, sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';

const TRANSACTIONS = new Set(['buyer', 'seller', 'tenant', 'landlord']);
const AVAILABILITY = new Set(['ready', 'agent_profile', 'public_reference', 'release_candidate', 'source_only']);
const MODES = new Set(['exclusive_choice', 'informational_appendix', 'reference_only', 'reviewed_disclosure', 'separate_workflow', 'unavailable']);
const code = value => typeof value === 'string' && /^(?:IABS|(?:TXR|TREC)-[A-Z0-9-]{1,24})$/.test(value);
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const error = (message, code) => Object.assign(new Error(message), {code, customerSafe: true});
const unavailable = () => error('The document library could not be confirmed. Your saved documents are unchanged. Try again.', 'package_library_unavailable');
const SELECTION_MESSAGES = new Set([
  'Choose either the short or long representation agreement.',
  'Add TREC-55-1 before selecting TREC-61-0.',
  'Choose at least one document for client signatures before adding your IABS.',
  'Choose up to eight signable documents per package. Your IABS does not count toward this limit.',
]);
const CLIENT_MESSAGES = new Set([...SELECTION_MESSAGES,
  'Add one or two clients to this package.', 'Each client needs a name of 180 characters or fewer.',
  'Enter a valid email address for each client.', 'Each client must be listed only once.',
  'Use a different email address for each client.', 'Review the property address.',
]);
export function documentPackageClientMessage(value) {
  return CLIENT_MESSAGES.has(value) ? value : 'Review the selected documents and each client’s name and email.';
}
export function documentPackageSelectionMessage(value) {
  return SELECTION_MESSAGES.has(value) ? value : 'Choose a transaction and review the selected documents.';
}
const invalid = message => error(documentPackageSelectionMessage(message), 'package_selection_invalid');

function list(value, valid, max = 20) {
  if (!Array.isArray(value) || value.length > max || new Set(value).size !== value.length || value.some(item => !valid(item))) throw unavailable();
  return [...value];
}

export function projectDocumentPackageCatalog(raw) {
  if (!plain(raw) || raw.schemaVersion !== 1 || !text(raw.packageName, 100) || !Array.isArray(raw.documents) || raw.documents.length < 1 || raw.documents.length > 100) throw unavailable();
  const documents = raw.documents.map(row => {
    if (!plain(row) || !code(row.code) || !text(row.name, 250) || !text(row.group, 60) || !AVAILABILITY.has(row.availability) || !MODES.has(row.package_mode)) throw unavailable();
    const transactions = list(row.transactions, value => TRANSACTIONS.has(value), 4);
    if (!transactions.length) throw unavailable();
    return {code: row.code, name: row.name, group: row.group, availability: row.availability,
      packageMode: row.package_mode, transactions, requires: list(row.requires, code),
      signers: list(row.signers, value => text(value, 60), 8)};
  });
  const codes = new Set(documents.map(row => row.code));
  if (codes.size !== documents.length || documents.some(row => row.requires.some(value => !codes.has(value)))) throw unavailable();
  const rules = raw.selectionRules;
  if (!plain(rules) || typeof rules.multipleDocuments !== 'boolean' || typeof rules.oneRepresentationAgreement !== 'boolean' || typeof rules.combinedSigningAvailable !== 'boolean' || !Number.isInteger(rules.maxSignableDocuments) || rules.maxSignableDocuments < 1 || rules.maxSignableDocuments > 20 || !text(rules.note, 1500)) throw unavailable();
  const status = raw.profileDocuments?.IABS?.status;
  return {schemaVersion: 1, packageName: raw.packageName, documents,
    selectionRules: {multipleDocuments: rules.multipleDocuments, oneRepresentationAgreement: rules.oneRepresentationAgreement,
      combinedSigningAvailable: rules.combinedSigningAvailable, maxSignableDocuments: rules.maxSignableDocuments, note: rules.note},
    profileDocuments: {IABS: {status: ['available', 'needs_setup', 'unavailable'].includes(status) ? status : 'unavailable'}}};
}

function selectionInput(input) {
  if (!plain(input) || Object.keys(input).some(key => !['transaction', 'documents'].includes(key)) || !TRANSACTIONS.has(input.transaction) || !Array.isArray(input.documents) || !input.documents.length || input.documents.length > 20 || input.documents.some(value => !code(value)) || new Set(input.documents).size !== input.documents.length) throw invalid();
  return {transaction: input.transaction, documents: [...input.documents]};
}

async function request(client, userId, body, {fetchImpl = fetch, isCurrent = () => true, timeoutMs = 20000} = {}, readResponse = null) {
  if (typeof userId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId) || !client?.auth?.getSession || !Number.isFinite(timeoutMs) || timeoutMs <= 0) throw unavailable();
  const controller = new AbortController(), deadlineAt = Date.now() + timeoutMs; let timer, privateBytes;
  const check = () => { if (!isCurrent()) throw accountChangedError(); if (controller.signal.aborted || Date.now() >= deadlineAt) throw unavailable(); };
  const session = async () => {
    check(); const result = await client.auth.getSession(); check();
    if (result?.error || !result?.data?.session?.access_token) throw sessionExpiredError();
    if (result.data.session.user?.id !== userId) throw accountChangedError();
    return result.data.session;
  };
  try {
    return await Promise.race([(async () => {
      const auth = await session();
      const response = await fetchWithSessionRecovery({fetchImpl: (...args) => {check(); return fetchImpl(...args);},
        url: HOME_OFFER_FLOW_ORIGIN + '/api/admin-dashboard', accessToken: auth.access_token,
        auth: client.auth, expectedUserId: userId, signal: controller.signal, deadlineAt,
        request: {method: 'POST', headers: {'Content-Type': 'application/json', Accept: readResponse ? 'application/pdf' : 'application/json'},
          body: JSON.stringify(body), credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'}});
      check(); if (response.status === 401) throw sessionExpiredError();
      if (response.status === 400) {
        let message;
        try {const raw = await response.text(); check(); if (raw.length <= 2000) message = JSON.parse(raw)?.error;} catch (_) {check();}
        if (body.action === 'validate_agent_document_package_draft') throw error(documentPackageClientMessage(message), 'package_details_invalid');
        throw invalid(message);
      }
      if (response.status === 409) throw error('This save reference changed or belongs to a different saved package. Open it before continuing.', 'package_reference_conflict');
      if (readResponse) {
        if (response.status !== 200) throw unavailable();
        privateBytes = await readResponse(response, check, controller.signal); check(); await session();
        const result = privateBytes; privateBytes = null; return result;
      }
      if (response.status !== 200 || (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') throw unavailable();
      const raw = await response.text(); check(); if (raw.length > 64000) throw unavailable();
      const value = JSON.parse(raw); if (!plain(value) || value.ok !== true) throw unavailable();
      await session(); return value;
    })(), new Promise((_, reject) => {timer = setTimeout(() => {controller.abort(); reject(unavailable());}, timeoutMs);})]);
  } catch (failure) {
    if (['account_changed', 'session_expired', 'session_refresh_timeout', 'package_selection_invalid', 'package_details_invalid', 'package_reference_conflict'].includes(failure?.code)) throw failure;
    throw unavailable();
  } finally {clearTimeout(timer); controller.abort(); privateBytes?.fill(0);}
}

export async function loadDocumentPackageCatalog(client, userId, options) {
  const value = await request(client, userId, {action: 'get_agent_document_package_catalog'}, options);
  return projectDocumentPackageCatalog(value.catalog);
}

// Validation is intentionally server-owned and read-only: never save, render,
// invite, retry a send, or infer readiness from a source appearing in the library.
export async function validateDocumentPackageSelection(client, userId, input, options) {
  const selection = selectionInput(input);
  const value = await request(client, userId, {action: 'validate_agent_document_package_selection', ...selection}, options);
  const row = value.selection;
  if (!plain(row) || row.transaction !== selection.transaction || !Array.isArray(row.documents) || row.documents.length !== selection.documents.length || row.documents.some((value, index) => value !== selection.documents[index]) || typeof row.combinedSigningAvailable !== 'boolean' || row.preparationMode !== 'existing_workflows') throw unavailable();
  return {...selection, combinedSigningAvailable: row.combinedSigningAvailable, preparationMode: row.preparationMode};
}

const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
const packageUnavailable = () => error('The package save could not be confirmed. Check the same save reference before trying again.', 'package_save_unconfirmed');
const versionUnavailable = () => error('This server cannot confirm native package saving. Your drafts are unchanged.', 'package_server_version');
const date = value => typeof value === 'string' && value.length <= 100 && /(Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value));

function requireNativePackageVersion(value) {
  if (value.nativePackageDraftVersion !== 1 || value.createRequestRecovery !== true || value.clientDetailsVersion !== 1) throw versionUnavailable();
}

export async function loadNativePackageCapabilities(client, userId, options) {
  let value;
  try {value = await request(client, userId, {action: 'native_document_package_capabilities', nativePackageDraftVersion: 1}, options);}
  catch (failure) {if (['account_changed', 'session_expired', 'session_refresh_timeout'].includes(failure?.code)) throw failure; throw versionUnavailable();}
  requireNativePackageVersion(value);
  return {nativePackageDraftVersion: 1, createRequestRecovery: true, clientDetailsVersion: 1,
    ...(value.nativePackageUpdateVersion === 1 ? {nativePackageUpdateVersion: 1} : {}),
    ...(value.nativePackagePreparationVersion === 1 ? {nativePackagePreparationVersion: 1} : {})};
}

export function captureNativePackageDetails(input) {
  if (!plain(input) || Object.keys(input).some(key => !['transaction', 'documents', 'clientInfo'].includes(key))) throw invalid();
  const selection = selectionInput({transaction: input.transaction, documents: input.documents});
  return {...selection, clientInfo: captureClientInfo(input.clientInfo)};
}

function captureClientInfo(info) {
  if (!plain(info) || Object.keys(info).some(key => !['parties', 'propertyAddress'].includes(key)) || !Array.isArray(info.parties) || info.parties.length < 1 || info.parties.length > 2) throw invalid();
  const parties = info.parties.map(party => {
    if (!plain(party) || Object.keys(party).sort().join(',') !== 'email,name' || typeof party.name !== 'string' || party.name.length > 2048 || typeof party.email !== 'string' || party.email.length > 2048) throw invalid();
    return {name: party.name, email: party.email};
  });
  const address = info.propertyAddress ?? '';
  if (typeof address !== 'string' || address.length > 2048) throw invalid();
  return {parties, propertyAddress: address};
}

export function buildNativePackageUpdate(input) {
  if (!plain(input) || Object.keys(input).sort().join(',') !== 'clientInfo,expectedVersion,packageId' || !uuid(input.packageId)
      || !Number.isInteger(input.expectedVersion) || input.expectedVersion < 1 || input.expectedVersion >= 2147483647) throw invalid();
  return {action: 'update_native_document_package_draft', nativePackageDraftVersion: 1,
    packageId: input.packageId.toLowerCase(), expectedVersion: input.expectedVersion, nativeClientInfo: captureClientInfo(input.clientInfo)};
}

export function buildNativePackageCreate(input) {
  if (!plain(input) || Object.keys(input).some(key => !['requestId', 'transaction', 'documents', 'clientInfo'].includes(key)) || !uuid(input.requestId)) throw invalid();
  const {clientInfo, ...selection} = captureNativePackageDetails({transaction: input.transaction, documents: input.documents, clientInfo: input.clientInfo});
  // Only wire bounds are checked here. Server normalization and eligibility
  // remain authoritative; nativeClientInfo cannot hit the legacy save DTO.
  return {action: 'create_native_document_package_draft', nativePackageDraftVersion: 1,
    requestId: input.requestId.toLowerCase(), ...selection, nativeClientInfo: clientInfo};
}

function projectPackageClientInfo(info, transaction, requireIabsProof = false) {
  if (!plain(info) || !Array.isArray(info.parties) || info.parties.length < 1 || info.parties.length > 2 || typeof info.propertyAddress !== 'string' || [...info.propertyAddress].length > 400) throw packageUnavailable();
  const parties = info.parties.map(party => {
    if (!plain(party) || !text(party.name, 360) || [...party.name].length > 180 || !text(party.email, 508) || [...party.email].length > 254 || party.role !== transaction) throw packageUnavailable();
    return {name: party.name, email: party.email, role: party.role};
  });
  const clientInfo = {parties, propertyAddress: info.propertyAddress};
  if (requireIabsProof) {
    const iabs = info.profileDocuments?.IABS;
    if (!plain(iabs) || !uuid(iabs.id) || !date(iabs.updatedAt)) throw packageUnavailable();
    clientInfo.profileDocuments = {IABS: {id: iabs.id, updatedAt: iabs.updatedAt}};
  }
  return clientInfo;
}

export function projectValidatedPackageDetails(draft, input) {
  const details = captureNativePackageDetails(input);
  const selection = draft?.selection;
  if (!plain(draft) || draft.saved !== false || draft.sent !== false || !plain(selection) || selection.transaction !== details.transaction || JSON.stringify(selection.documents) !== JSON.stringify(details.documents) || typeof selection.combinedSigningAvailable !== 'boolean' || selection.preparationMode !== 'existing_workflows') throw packageUnavailable();
  return {selection: {transaction: selection.transaction, documents: [...selection.documents], combinedSigningAvailable: selection.combinedSigningAvailable, preparationMode: selection.preparationMode},
    clientInfo: projectPackageClientInfo(draft.clientInfo, selection.transaction), saved: false, sent: false};
}

export async function validateNativePackageDetails(client, userId, input, options) {
  const details = captureNativePackageDetails(input);
  const value = await request(client, userId, {action: 'validate_agent_document_package_draft', ...details}, options);
  return projectValidatedPackageDetails(value.draft, details);
}

export function projectNativePackageDraft(raw, {userId, requestId, packageId} = {}) {
  if (!plain(raw) || !uuid(raw.id) || raw.ownerUserId !== userId || !uuid(userId) || raw.requestId !== null && !uuid(raw.requestId) || requestId !== undefined && raw.requestId !== requestId || packageId !== undefined && raw.id !== packageId || !TRANSACTIONS.has(raw.transaction) || !Array.isArray(raw.documents) || !raw.documents.length || raw.documents.length > 20 || raw.documents.some(value => !code(value)) || new Set(raw.documents).size !== raw.documents.length || !Number.isInteger(raw.version) || raw.version < 1 || !['draft', 'ready_for_review', 'sent', 'signed', 'void', 'failed'].includes(raw.status) || raw.saved !== true || typeof raw.sent !== 'boolean' || typeof raw.deliveryTracked !== 'boolean' || typeof raw.deliveryReserved !== 'boolean' || !date(raw.createdAt) || !date(raw.updatedAt)) throw packageUnavailable();
  const clientInfo = projectPackageClientInfo(raw.clientInfo, raw.transaction, raw.documents.includes('IABS'));
  return {id: raw.id, ownerUserId: userId, requestId: raw.requestId, transaction: raw.transaction,
    documents: [...raw.documents], clientInfo, version: raw.version, status: raw.status,
    saved: true, sent: raw.sent, deliveryTracked: raw.deliveryTracked, deliveryReserved: raw.deliveryReserved, createdAt: raw.createdAt, updatedAt: raw.updatedAt};
}

async function nativePackageRequest(client, userId, body, options) {
  try {const value = await request(client, userId, body, options); requireNativePackageVersion(value); return value;}
  catch (failure) {
    if (['account_changed', 'session_expired', 'session_refresh_timeout', 'package_server_version', 'package_reference_conflict'].includes(failure?.code)) throw failure;
    if (failure?.code === 'package_selection_invalid') {
      if (body.action === 'validate_native_document_package_preparation') throw error('Choose saved forms for every selected document and the same clients, without duplicates.', 'package_preparation_invalid');
      if (!['create_native_document_package_draft', 'update_native_document_package_draft'].includes(body.action)) throw versionUnavailable();
      throw error('Review the document selection and each client’s name and email.', 'package_details_invalid');
    }
    throw packageUnavailable();
  }
}

export async function createNativeDocumentPackageDraft(client, userId, input, options) {
  const body = buildNativePackageCreate(input);
  // Read-only negotiation first; even a rollback after negotiation rejects the
  // distinct action/field DTO before a legacy save can write anything.
  await loadNativePackageCapabilities(client, userId, options);
  const value = await nativePackageRequest(client, userId, body, options);
  if (value.requestId !== body.requestId || value.package === null) throw packageUnavailable();
  const result = projectNativePackageDraft(value.package, {userId, requestId: body.requestId});
  if (result.transaction !== body.transaction || JSON.stringify(result.documents) !== JSON.stringify(body.documents)) throw packageUnavailable();
  return result;
}

export async function loadNativeDocumentPackageAttempt(client, userId, requestId, options) {
  if (!uuid(requestId)) throw invalid();
  requestId = requestId.toLowerCase();
  const value = await nativePackageRequest(client, userId, {action: 'get_native_document_package_attempt', nativePackageDraftVersion: 1, requestId}, options);
  if (value.requestId !== requestId) throw packageUnavailable();
  return value.package === null ? null : projectNativePackageDraft(value.package, {userId, requestId});
}

export async function loadNativeDocumentPackageDraft(client, userId, packageId, options) {
  if (!uuid(packageId)) throw invalid();
  packageId = packageId.toLowerCase();
  const value = await nativePackageRequest(client, userId, {action: 'get_native_document_package_draft', nativePackageDraftVersion: 1, packageId}, options);
  if (value.packageId !== packageId) throw packageUnavailable();
  return value.package === null ? null : projectNativePackageDraft(value.package, {userId, packageId});
}

export async function updateNativeDocumentPackageDraft(client, userId, input, options) {
  const body = buildNativePackageUpdate(input);
  const capabilities = await loadNativePackageCapabilities(client, userId, options);
  if (capabilities.nativePackageUpdateVersion !== 1) throw versionUnavailable();
  try {
    const value = await nativePackageRequest(client, userId, body, options);
    if (value.nativePackageUpdateVersion !== 1 || value.packageId !== body.packageId || value.package === null) throw packageUnavailable();
    const saved = projectNativePackageDraft(value.package, {userId, packageId: body.packageId});
    if (saved.version !== body.expectedVersion + 1) throw packageUnavailable();
    return saved;
  } catch (failure) {
    if (failure?.code === 'package_save_unconfirmed') throw error('The change could not be confirmed. Refresh this saved package before editing again.', 'package_update_unconfirmed');
    throw failure;
  }
}

function preparationContext(input, withSources = false) {
  const expected = withSources ? 'agreementIds,disclosureIds,expectedVersion,packageId' : 'expectedVersion,packageId';
  if (!plain(input) || Object.keys(input).sort().join(',') !== expected || !uuid(input.packageId)
      || !Number.isInteger(input.expectedVersion) || input.expectedVersion < 1 || input.expectedVersion > 2147483647) throw invalid();
  return {packageId: input.packageId.toLowerCase(), expectedVersion: input.expectedVersion};
}

export function projectNativePackagePreparation(raw, {userId, packageId, expectedVersion}) {
  requireNativePackageVersion(raw);
  if (raw.nativePackagePreparationVersion !== 1 || raw.packageId !== packageId || typeof raw.selectionValid !== 'boolean' || typeof raw.canPrepare !== 'boolean') throw packageUnavailable();
  const saved = projectNativePackageDraft(raw.package, {userId, packageId});
  if (saved.version !== expectedVersion || !Array.isArray(raw.documents) || raw.documents.length !== saved.documents.length
      || !Array.isArray(raw.candidates) || raw.candidates.length > 200
      || raw.canPrepare && (!raw.selectionValid || !['draft', 'ready_for_review', 'failed'].includes(saved.status) || saved.sent || saved.deliveryTracked || saved.deliveryReserved)
      || !raw.canPrepare && raw.candidates.length) throw packageUnavailable();
  const documents = raw.documents.map((row, index) => {
    if (!plain(row) || row.code !== saved.documents[index] || !text(row.name, 250)) throw packageUnavailable();
    return {code: row.code, name: row.name};
  });
  const names = saved.clientInfo.parties.map(row => row.name), identities = new Set();
  const candidates = raw.candidates.map(row => {
    if (!plain(row) || !uuid(row.id) || !['agreement', 'seller_disclosure'].includes(row.sourceKind)
        || row.sourceKind === 'seller_disclosure' && row.formCode !== 'TREC-55-1' || !['draft', 'failed'].includes(row.status)
        || !['available', 'this_package', 'other_request'].includes(row.signingAvailability) || !date(row.updatedAt)
        || JSON.stringify(row.clientNames) !== JSON.stringify(names) || !Array.isArray(row.documentCodes) || !row.documentCodes.length
        || new Set(row.documentCodes).size !== row.documentCodes.length || row.documentCodes.some(code => !saved.documents.includes(code))
        || !row.documentCodes.includes(row.formCode)) throw packageUnavailable();
    const id = row.id.toLowerCase(), key = row.sourceKind + ':' + id;
    if (identities.has(key)) throw packageUnavailable(); identities.add(key);
    const result = {id, sourceKind: row.sourceKind, formCode: row.formCode, documentCodes: [...row.documentCodes],
      clientNames: [...names], status: row.status, updatedAt: row.updatedAt, signingAvailability: row.signingAvailability};
    if (row.sourceKind === 'seller_disclosure') {
      if (typeof row.propertyAddress !== 'string' || [...row.propertyAddress].length > 400) throw packageUnavailable();
      result.propertyAddress = row.propertyAddress;
    }
    return result;
  });
  return {package: saved, documents, candidates, selectionValid: raw.selectionValid, canPrepare: raw.canPrepare};
}

export async function loadNativePackagePreparation(client, userId, input, options) {
  const context = preparationContext(input);
  const value = await nativePackageRequest(client, userId, {action: 'get_native_document_package_preparation', nativePackageDraftVersion: 1, ...context}, options);
  return projectNativePackagePreparation(value, {userId, ...context});
}

export async function validateNativePackagePreparation(client, userId, input, options) {
  const context = preparationContext(input, true);
  const agreementIds = list(input.agreementIds, uuid, 8).map(value => value.toLowerCase());
  const disclosureIds = list(input.disclosureIds, uuid, 1).map(value => value.toLowerCase());
  if (!agreementIds.length && !disclosureIds.length || agreementIds.length + disclosureIds.length > 8
      || new Set(agreementIds).size !== agreementIds.length) throw invalid();
  const value = await nativePackageRequest(client, userId, {action: 'validate_native_document_package_preparation', nativePackageDraftVersion: 1, ...context, agreementIds, disclosureIds}, options);
  if (value.nativePackagePreparationVersion !== 1 || value.packageId !== context.packageId || value.expectedVersion !== context.expectedVersion
      || value.compatible !== true || value.sent !== false || typeof value.combinedSigningAvailable !== 'boolean'
      || JSON.stringify(value.agreementIds) !== JSON.stringify(agreementIds) || JSON.stringify(value.disclosureIds) !== JSON.stringify(disclosureIds)) throw packageUnavailable();
  return {...context, agreementIds, disclosureIds, compatible: true, combinedSigningAvailable: value.combinedSigningAvailable, sent: false};
}

// Read-only metadata is not evidence that a PDF was opened or a send confirmed.
function packageReviewContext(input) {
  const context = preparationContext(input, true);
  const agreementIds = list(input.agreementIds, uuid, 8).map(value => value.toLowerCase());
  const disclosureIds = list(input.disclosureIds, uuid, 1).map(value => value.toLowerCase());
  if (!agreementIds.length && !disclosureIds.length || agreementIds.length + disclosureIds.length > 8
      || new Set(agreementIds).size !== agreementIds.length) throw invalid();
  return {...context, agreementIds, disclosureIds};
}

export async function loadNativePackageReview(client, userId, input, options) {
  const context = packageReviewContext(input);
  const raw = await request(client, userId, {action: 'review_native_document_package', nativePackageReviewVersion: 1,
    ...context}, options);
  return projectNativePackageReview(raw, userId, context);
}

export function projectNativePackageReview(raw, userId, input, {tracked = false} = {}) {
  const context = packageReviewContext(input), {agreementIds, disclosureIds} = context;
  if (!plain(raw)) throw packageUnavailable();
  if (raw.nativePackageReviewVersion !== 1 || raw.packageId !== context.packageId || raw.expectedVersion !== context.expectedVersion
      || JSON.stringify(raw.agreementIds) !== JSON.stringify(agreementIds) || JSON.stringify(raw.disclosureIds) !== JSON.stringify(disclosureIds)
      || typeof raw.packageFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(raw.packageFingerprint)
      || raw.sent !== false || raw.providerRequestCreated !== false || raw.applySigningOrder !== false
      || typeof raw.combinedSigningAvailable !== 'boolean') throw packageUnavailable();
  const saved = projectNativePackageDraft(raw.package, {userId, packageId: context.packageId});
  if (saved.version !== context.expectedVersion || !['draft', 'ready_for_review', 'failed'].includes(saved.status)
      || saved.sent || (tracked ? !saved.deliveryTracked || !saved.deliveryReserved : saved.deliveryTracked || saved.deliveryReserved)
      || !Array.isArray(raw.documents) || raw.documents.length !== agreementIds.length + disclosureIds.length
      || !Array.isArray(raw.recipients) || !raw.recipients.length || raw.recipients.length > 128) throw packageUnavailable();
  const sources = [...agreementIds.map(id => ['agreement', id]), ...disclosureIds.map(id => ['seller_disclosure', id])];
  const documents = raw.documents.map((row, index) => {
    if (!plain(row) || row.index !== index || row.sourceKind !== sources[index][0] || row.sourceId !== sources[index][1]
        || !date(row.sourceVersion) || !code(row.formCode) || row.sourceKind === 'seller_disclosure' && row.formCode !== 'TREC-55-1'
        || row.fileName !== 'HomeOfferFlow_' + row.formCode.replaceAll('-', '_') + '.pdf'
        || ['pageCount', 'byteLength', 'fieldCount'].some(key => !Number.isSafeInteger(row[key]) || row[key] < 1)
        || !Array.isArray(row.documentCodes) || !row.documentCodes.length || new Set(row.documentCodes).size !== row.documentCodes.length
        || !Array.isArray(row.documentNames) || row.documentNames.length !== row.documentCodes.length || row.documentNames.some(value => !text(value, 250))
        || !row.documentCodes.includes(row.formCode) || row.documentCodes.some(value => !saved.documents.includes(value))
        || JSON.stringify(row.informationOnly) !== JSON.stringify(row.documentCodes.filter(value => value === 'IABS'))) throw packageUnavailable();
    return {index, sourceKind: row.sourceKind, sourceId: row.sourceId, sourceVersion: row.sourceVersion,
      formCode: row.formCode, fileName: row.fileName, documentCodes: [...row.documentCodes], documentNames: [...row.documentNames], informationOnly: [...row.informationOnly],
      pageCount: row.pageCount, byteLength: row.byteLength, fieldCount: row.fieldCount};
  });
  const included = documents.flatMap(row => row.documentCodes);
  if (new Set(included).size !== included.length || included.length !== saved.documents.length
      || saved.documents.some(value => !included.includes(value))) throw packageUnavailable();
  const ids = new Set(), emails = new Set();
  const recipients = raw.recipients.map(row => {
    if (!plain(row) || typeof row.id !== 'string' || !/^[A-Za-z0-9_-]{1,180}$/.test(row.id) || !text(row.name, 1000)
        || !text(row.email, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)
        || ids.has(row.id) || emails.has(row.email.toLowerCase())) throw packageUnavailable();
    ids.add(row.id); emails.add(row.email.toLowerCase()); return {id: row.id, name: row.name, email: row.email};
  });
  return {...context, agreementIds, disclosureIds, package: saved, packageFingerprint: raw.packageFingerprint,
    documents, recipients, applySigningOrder: false, combinedSigningAvailable: raw.combinedSigningAvailable,
    sent: false, providerRequestCreated: false};
}

export async function loadNativePackagePdf(client, userId, review, documentIndex, options) {
  const input = {packageId: review?.packageId, expectedVersion: review?.expectedVersion,
    agreementIds: review?.agreementIds, disclosureIds: review?.disclosureIds};
  // The model stores the projected response. Restore only its protocol marker
  // for strict revalidation; caller-provided raw metadata is never authority.
  const verified = projectNativePackageReview({...review, nativePackageReviewVersion: 1}, userId, input);
  if (!Number.isInteger(documentIndex) || documentIndex < 0 || documentIndex >= verified.documents.length) throw invalid();
  const doc = verified.documents[documentIndex];
  const body = {action: 'preview_native_document_package', nativePackageReviewVersion: 1,
    packageId: verified.packageId, expectedVersion: verified.expectedVersion,
    agreementIds: [...verified.agreementIds], disclosureIds: [...verified.disclosureIds],
    confirmedPackageFingerprint: verified.packageFingerprint, documentIndex, expectedSourceVersion: doc.sourceVersion};
  return request(client, userId, body, {timeoutMs: 90000, ...options}, (response, check, signal) => readPackagePdf(response, check, signal, verified, documentIndex));
}

async function readPackagePdf(response, check, signal, verified, documentIndex, additionalHeaders = {}) {
    const doc = verified.documents[documentIndex];
    const header = key => response.headers?.get?.(key);
    const expected = {'X-HomeOfferFlow-Package-Id': verified.packageId, 'X-HomeOfferFlow-Package-Version': String(verified.expectedVersion),
      'X-HomeOfferFlow-Packet-Fingerprint': verified.packageFingerprint, 'X-HomeOfferFlow-Document-Index': String(documentIndex),
      'X-HomeOfferFlow-Source-Id': doc.sourceId, 'X-HomeOfferFlow-Source-Version': doc.sourceVersion,
      'X-HomeOfferFlow-Page-Count': String(doc.pageCount), ...additionalHeaders};
    if (header('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/pdf'
        || Object.entries(expected).some(([key, value]) => header(key) !== value)) throw unavailable();
    const length = header('Content-Length');
    if (!/^[1-9]\d*$/.test(length || '') || !Number.isSafeInteger(Number(length))) throw unavailable();
    let bytes;
    try {
      bytes = await readBoundedPrivatePdf(response, signal, {maxBytes: Number(length), check, error: unavailable}); check();
      // Regeneration can change PDF metadata/length. Its semantic identity and
      // current response length are authoritative; never rewrite the PDF.
      if (bytes.length !== Number(length) || ![37, 80, 68, 70, 45].every((value, index) => bytes[index] === value)) throw unavailable();
      return bytes;
    } catch (failure) {bytes?.fill(0); throw failure;}
}

const deliveryUnavailable = () => error('Delivery could not be confirmed. Check this same saved attempt before sending again.', 'package_delivery_unconfirmed');
const deliveryStates = new Set(['no_saved_attempt', 'creation_unconfirmed', 'draft', 'sent', 'signed', 'void']);
export function projectNativePackageDelivery(raw, userId, packageId, fingerprint) {
  if (!plain(raw) || raw.nativePackageDeliveryVersion !== 1 || raw.packageId !== packageId || !deliveryStates.has(raw.state)
      || !['saved', 'provider', 'send'].includes(raw.statusSource) || typeof raw.recovered !== 'boolean'
      || typeof raw.deliveryConfirmed !== 'boolean' || typeof raw.providerRequestCreated !== 'boolean'
      || raw.testMode !== null && typeof raw.testMode !== 'boolean') throw deliveryUnavailable();
  const saved = projectNativePackageDraft(raw.package, {userId, packageId});
  if (fingerprint !== undefined && raw.packageFingerprint !== fingerprint) throw deliveryUnavailable();
  let recoverySelection = null;
  if (raw.recoverySelection != null) {
    const selected = raw.recoverySelection;
    if (raw.state !== 'draft' || !plain(selected) || Object.keys(selected).sort().join(',') !== 'agreementIds,disclosureIds') throw deliveryUnavailable();
    const agreementIds = list(selected.agreementIds, uuid, 8).map(value => value.toLowerCase());
    const disclosureIds = list(selected.disclosureIds, uuid, 1).map(value => value.toLowerCase());
    if (!agreementIds.length && !disclosureIds.length || agreementIds.length + disclosureIds.length > 8) throw deliveryUnavailable();
    recoverySelection = {agreementIds, disclosureIds};
  }
  if (raw.state === 'no_saved_attempt') {
    if (raw.documentId !== null || raw.packageFingerprint !== null && !/^[a-f0-9]{64}$/.test(raw.packageFingerprint || '')
        || saved.sent || saved.deliveryTracked || saved.deliveryReserved || !['draft', 'ready_for_review', 'failed'].includes(saved.status)
        || raw.deliveryConfirmed || raw.providerRequestCreated || raw.recovered || raw.statusSource !== 'saved') throw deliveryUnavailable();
  } else {
    if (typeof raw.packageFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(raw.packageFingerprint)
        || fingerprint !== undefined && raw.packageFingerprint !== fingerprint || !saved.deliveryReserved) throw deliveryUnavailable();
    if (raw.state === 'creation_unconfirmed') {
      if (raw.documentId !== null || saved.deliveryTracked || saved.sent || raw.deliveryConfirmed || raw.providerRequestCreated
          || raw.statusSource !== 'saved' || raw.recovered || !['draft', 'ready_for_review', 'failed'].includes(saved.status)) throw deliveryUnavailable();
    } else {
      if (typeof raw.documentId !== 'string' || !/^[A-Za-z0-9_-]{1,180}$/.test(raw.documentId) || !saved.deliveryTracked
          || raw.state === 'draft' && (!['draft', 'ready_for_review', 'failed'].includes(saved.status) || saved.sent)
          || raw.state !== 'draft' && saved.status !== raw.state
          || ['sent', 'signed'].includes(raw.state) && !saved.sent
          || raw.deliveryConfirmed !== ['sent', 'signed'].includes(raw.state)) throw deliveryUnavailable();
    }
  }
  return {packageId, package: saved, packageFingerprint: raw.packageFingerprint, state: raw.state, documentId: raw.documentId,
    deliveryConfirmed: raw.deliveryConfirmed, recovered: raw.recovered, providerRequestCreated: raw.providerRequestCreated,
    testMode: raw.testMode, statusSource: raw.statusSource, recoverySelection};
}

async function packageDeliveryRequest(client, userId, body, options) {
  try {return await request(client, userId, body, {timeoutMs: 150000, ...options});}
  catch (failure) {
    if (['account_changed', 'session_expired', 'session_refresh_timeout'].includes(failure?.code)) throw failure;
    throw deliveryUnavailable();
  }
}

export async function sendNativeDocumentPackage(client, userId, review, confirmation, options) {
  const context = {packageId: review?.packageId, expectedVersion: review?.expectedVersion,
    agreementIds: review?.agreementIds, disclosureIds: review?.disclosureIds};
  const verified = projectNativePackageReview({...review, nativePackageReviewVersion: 1}, userId, context);
  if (!plain(confirmation) || Object.keys(confirmation).sort().join(',') !== 'confirmed,viewedDocuments'
      || confirmation.confirmed !== true || !verified.combinedSigningAvailable || !Array.isArray(confirmation.viewedDocuments)
      || confirmation.viewedDocuments.some(value => !Number.isInteger(value))
      || JSON.stringify([...confirmation.viewedDocuments].sort((a, b) => a - b)) !== JSON.stringify(verified.documents.map(row => row.index))) throw deliveryUnavailable();
  const body = {action: 'send_native_document_package', nativePackageDeliveryVersion: 1,
    packageId: verified.packageId, expectedVersion: verified.expectedVersion,
    agreementIds: [...verified.agreementIds], disclosureIds: [...verified.disclosureIds],
    confirmedPackageFingerprint: verified.packageFingerprint, confirmedRecipients: verified.recipients.map(row => ({...row})),
    viewedDocuments: [...confirmation.viewedDocuments], confirmed: true};
  const raw = await packageDeliveryRequest(client, userId, body, options);
  const result = projectNativePackageDelivery(raw, userId, verified.packageId, verified.packageFingerprint);
  if (result.statusSource !== 'send' || !['sent', 'signed', 'void'].includes(result.state) || typeof result.testMode !== 'boolean'
      || result.package.version <= verified.expectedVersion || result.providerRequestCreated !== !result.recovered
      || ['requestId', 'transaction', 'documents', 'clientInfo'].some(key => JSON.stringify(result.package[key]) !== JSON.stringify(verified.package[key]))) throw deliveryUnavailable();
  return result;
}

export async function loadNativePackageDelivery(client, userId, packageId, options) {
  if (!uuid(packageId)) throw deliveryUnavailable(); packageId = packageId.toLowerCase();
  const raw = await packageDeliveryRequest(client, userId, {action: 'get_native_document_package_delivery', nativePackageDeliveryVersion: 1, packageId}, options);
  const result = projectNativePackageDelivery(raw, userId, packageId);
  if (result.statusSource !== 'saved' || result.providerRequestCreated || result.testMode !== null) throw deliveryUnavailable();
  return result;
}

export async function checkNativePackageDelivery(client, userId, input, options) {
  if (!plain(input) || Object.keys(input).sort().join(',') !== 'packageFingerprint,packageId' || !uuid(input.packageId)
      || typeof input.packageFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(input.packageFingerprint)) throw deliveryUnavailable();
  const packageId = input.packageId.toLowerCase(), fingerprint = input.packageFingerprint;
  const raw = await packageDeliveryRequest(client, userId, {action: 'check_native_document_package_delivery', nativePackageDeliveryVersion: 1,
    packageId, confirmedPackageFingerprint: fingerprint}, options);
  const result = projectNativePackageDelivery(raw, userId, packageId, fingerprint);
  if (result.providerRequestCreated || result.testMode !== null
      || result.statusSource !== (['no_saved_attempt', 'creation_unconfirmed'].includes(result.state) ? 'saved' : 'provider')) throw deliveryUnavailable();
  return result;
}

function packageRecoveryContext(input) {
  if (!plain(input) || Object.keys(input).sort().join(',') !== 'agreementIds,disclosureIds,expectedDocumentId,expectedRequestFingerprint,expectedVersion,packageId'
      || typeof input.expectedDocumentId !== 'string' || !/^[A-Za-z0-9_-]{1,180}$/.test(input.expectedDocumentId)
      || typeof input.expectedRequestFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(input.expectedRequestFingerprint)) throw deliveryUnavailable();
  const selected = packageReviewContext(Object.fromEntries(['packageId', 'expectedVersion', 'agreementIds', 'disclosureIds'].map(key => [key, input[key]])));
  return {...selected, expectedDocumentId: input.expectedDocumentId, expectedRequestFingerprint: input.expectedRequestFingerprint};
}

export function projectNativePackageRecoveryReview(raw, userId, input) {
  const context = packageRecoveryContext(input);
  if (!plain(raw) || raw.nativePackageRecoveryVersion !== 1 || raw.nativePackageReviewVersion !== 1
      || raw.documentId !== context.expectedDocumentId || raw.requestFingerprint !== context.expectedRequestFingerprint
      || raw.packageFingerprint !== context.expectedRequestFingerprint
      || typeof raw.recoveryFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(raw.recoveryFingerprint)) throw deliveryUnavailable();
  const selected = Object.fromEntries(['packageId', 'expectedVersion', 'agreementIds', 'disclosureIds'].map(key => [key, context[key]]));
  const reviewed = projectNativePackageReview(raw, userId, selected, {tracked: true});
  return {...reviewed, nativePackageReviewVersion: 1, nativePackageRecoveryVersion: 1, documentId: raw.documentId,
    requestFingerprint: raw.requestFingerprint, recoveryFingerprint: raw.recoveryFingerprint};
}

export async function loadNativePackageRecoveryReview(client, userId, input, options) {
  const context = packageRecoveryContext(input);
  const raw = await request(client, userId, {action: 'review_native_document_package_recovery', nativePackageRecoveryVersion: 1,
    ...context}, {timeoutMs: 90000, ...options});
  return projectNativePackageRecoveryReview(raw, userId, context);
}

const recoveryContext = review => ({packageId: review?.packageId, expectedVersion: review?.expectedVersion,
  agreementIds: review?.agreementIds, disclosureIds: review?.disclosureIds,
  expectedDocumentId: review?.documentId, expectedRequestFingerprint: review?.requestFingerprint});

export async function loadNativePackageRecoveryPdf(client, userId, review, documentIndex, options) {
  const verified = projectNativePackageRecoveryReview(review, userId, recoveryContext(review));
  if (!Number.isInteger(documentIndex) || documentIndex < 0 || documentIndex >= verified.documents.length) throw deliveryUnavailable();
  const body = {action: 'preview_native_document_package_recovery', nativePackageRecoveryVersion: 1, ...recoveryContext(verified),
    confirmedRecoveryFingerprint: verified.recoveryFingerprint, documentIndex, expectedSourceVersion: verified.documents[documentIndex].sourceVersion};
  return request(client, userId, body, {timeoutMs: 90000, ...options}, (response, check, signal) => readPackagePdf(response, check, signal, verified, documentIndex, {
    'X-HomeOfferFlow-Document-Id': verified.documentId, 'X-HomeOfferFlow-Recovery-Fingerprint': verified.recoveryFingerprint}));
}

export async function recoverNativeDocumentPackage(client, userId, review, confirmation, options) {
  const verified = projectNativePackageRecoveryReview(review, userId, recoveryContext(review));
  if (!plain(confirmation) || Object.keys(confirmation).sort().join(',') !== 'confirmed,viewedDocuments'
      || confirmation.confirmed !== true || !verified.combinedSigningAvailable || !Array.isArray(confirmation.viewedDocuments)
      || confirmation.viewedDocuments.some(value => !Number.isInteger(value))
      || JSON.stringify([...confirmation.viewedDocuments].sort((a, b) => a - b)) !== JSON.stringify(verified.documents.map(row => row.index))) throw deliveryUnavailable();
  const body = {action: 'recover_native_document_package', nativePackageRecoveryVersion: 1, ...recoveryContext(verified),
    confirmedRecoveryFingerprint: verified.recoveryFingerprint, confirmedRecipients: verified.recipients.map(row => ({...row})),
    viewedDocuments: [...confirmation.viewedDocuments], confirmed: true};
  const raw = await packageDeliveryRequest(client, userId, body, options);
  const result = projectNativePackageDelivery(raw, userId, verified.packageId, verified.packageFingerprint);
  if (result.statusSource !== 'send' || result.documentId !== verified.documentId || result.recovered !== true || result.providerRequestCreated !== false
      || !['sent', 'signed', 'void'].includes(result.state) || typeof result.testMode !== 'boolean' || result.package.version <= verified.expectedVersion
      || ['requestId', 'transaction', 'documents', 'clientInfo'].some(key => JSON.stringify(result.package[key]) !== JSON.stringify(verified.package[key]))) throw deliveryUnavailable();
  return result;
}

const historyInstant = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value) && date(value) && new Date(value).toISOString() === value.slice(0, 23) + 'Z';
const historyCursor = value => {
  if (value === null) return null;
  if (!plain(value) || Object.keys(value).length !== 2 || !uuid(value.id) || !historyInstant(value.updatedAt)) throw packageUnavailable();
  return {updatedAt: value.updatedAt, id: value.id.toLowerCase()};
};
const historyBefore = (left, right) => left.updatedAt < right.updatedAt || left.updatedAt === right.updatedAt && left.id < right.id;

export function projectNativePackageSummary(raw, userId) {
  if (!plain(raw) || raw.ownerUserId !== userId || !uuid(userId) || !uuid(raw.id) || !TRANSACTIONS.has(raw.transaction)
      || !Array.isArray(raw.documents) || !raw.documents.length || raw.documents.length > 20 || new Set(raw.documents).size !== raw.documents.length || raw.documents.some(value => !code(value))
      || !Array.isArray(raw.clientNames) || ![1, 2].includes(raw.clientNames.length) || raw.clientNames.some(value => !text(value, 180))
      || typeof raw.propertyAddress !== 'string' || raw.propertyAddress.length > 400 || !Number.isSafeInteger(raw.version) || raw.version < 1
      || !['draft', 'ready_for_review', 'sent', 'signed', 'void', 'failed'].includes(raw.status)
      || ['sent', 'deliveryTracked', 'deliveryReserved'].some(key => typeof raw[key] !== 'boolean') || !historyInstant(raw.updatedAt)) throw packageUnavailable();
  return {id: raw.id.toLowerCase(), ownerUserId: userId, transaction: raw.transaction, documents: [...raw.documents], clientNames: [...raw.clientNames],
    propertyAddress: raw.propertyAddress, version: raw.version, status: raw.status, sent: raw.sent, deliveryTracked: raw.deliveryTracked, deliveryReserved: raw.deliveryReserved, updatedAt: raw.updatedAt};
}

export function projectNativePackageHistory(raw, userId, before = null) {
  const cursor = historyCursor(before);
  if (!plain(raw) || raw.nativePackageDraftVersion !== 1 || raw.nativePackageHistoryVersion !== 1 || raw.ownerUserId !== userId || raw.pageSize !== 10
      || !Array.isArray(raw.packages) || raw.packages.length > 10 || typeof raw.hasMore !== 'boolean') throw packageUnavailable();
  const packages = raw.packages.map(row => projectNativePackageSummary(row, userId)), nextCursor = historyCursor(raw.nextCursor);
  if (new Set(packages.map(row => row.id)).size !== packages.length || packages.some((row, index) => index > 0 && !historyBefore(row, packages[index - 1]))
      || cursor && packages.some(row => !historyBefore(row, cursor)) || raw.hasMore !== (nextCursor !== null)
      || raw.hasMore && (packages.length !== 10 || nextCursor.id !== packages.at(-1).id || nextCursor.updatedAt !== packages.at(-1).updatedAt)) throw packageUnavailable();
  return {packages, hasMore: raw.hasMore, nextCursor};
}

export async function loadNativePackageHistory(client, userId, before = null, options) {
  const cursor = historyCursor(before);
  const raw = await request(client, userId, {action: 'list_native_document_packages', nativePackageHistoryVersion: 1, cursor}, options);
  return projectNativePackageHistory(raw, userId, cursor);
}

export async function loadNativeCompletedPackagePdf(client, userId, attempt, options) {
  const verified = projectNativePackageDelivery({...attempt, nativePackageDeliveryVersion: 1}, userId, attempt?.packageId);
  if (verified.state !== 'signed' || !verified.documentId || !verified.packageFingerprint || !verified.package.sent) throw deliveryUnavailable();
  const body = {action: 'download_native_document_package_pdf', nativePackageDocumentVersion: 1, packageId: verified.packageId,
    expectedVersion: verified.package.version, expectedUpdatedAt: verified.package.updatedAt,
    expectedDocumentId: verified.documentId, confirmedPackageFingerprint: verified.packageFingerprint};
  return request(client, userId, body, {timeoutMs: 150000, ...options}, async (response, check, signal) => {
    const header = name => response.headers?.get?.(name);
    const expected = {'X-HomeOfferFlow-Native-Package-Document-Version': '1', 'X-HomeOfferFlow-Package-Id': verified.packageId,
      'X-HomeOfferFlow-Package-Version': String(verified.package.version), 'X-HomeOfferFlow-Package-Updated-At': verified.package.updatedAt,
      'X-HomeOfferFlow-Document-Id': verified.documentId, 'X-HomeOfferFlow-Packet-Fingerprint': verified.packageFingerprint,
      'X-HomeOfferFlow-Document-Kind': 'completed'};
    if (header('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/pdf'
        || Object.entries(expected).some(([key, value]) => header(key) !== value)
        || !/^[1-9]\d*$/.test(header('X-HomeOfferFlow-Page-Count') || '') || !Number.isSafeInteger(Number(header('X-HomeOfferFlow-Page-Count')))) throw deliveryUnavailable();
    const length = header('Content-Length');
    if (!/^[1-9]\d*$/.test(length || '') || !Number.isSafeInteger(Number(length))) throw deliveryUnavailable();
    let bytes;
    try {
      bytes = await readBoundedPrivatePdf(response, signal, {maxBytes: Number(length), check, error: deliveryUnavailable}); check();
      if (bytes.length !== Number(length) || ![37, 80, 68, 70, 45].every((value, index) => bytes[index] === value)) throw deliveryUnavailable();
      return bytes;
    } catch (failure) {bytes?.fill?.(0); throw failure;}
  });
}
