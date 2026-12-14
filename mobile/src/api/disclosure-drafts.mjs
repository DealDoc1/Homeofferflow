import {accountChangedError, fetchWithSessionRecovery, sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {HOME_OFFER_FLOW_ORIGIN} from '../config/service-origin.mjs';
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
const text = (value, limit) => typeof value === 'string' && [...value].length <= limit;
const fail = (message, code = 'disclosure_unconfirmed') => Object.assign(Error(message), {code, customerSafe: true});
const unavailable = () => fail('The disclosure could not be confirmed. Check the same saved reference before trying again.');
const invalid = () => fail('Review the property, client names, disclosure answers and approved sources.', 'disclosure_answers_invalid');
const unsupported = () => fail('This app cannot confirm disclosure saving. Check your saved forms before another attempt.', 'disclosure_server_version');
const version = value => {if (value?.nativeDisclosureDraftVersion !== 1 || value.workflowActivated !== false) throw unsupported();};
async function request(client, userId, path, body, {fetchImpl = fetch, isCurrent = () => true, timeoutMs = 20000} = {}) {
  if (!client?.auth || !uuid(userId)) throw sessionExpiredError();
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw TypeError('A positive document timeout is required.');
  const encoded = body ? JSON.stringify(body) : null;
  if (encoded?.length > 1048576) throw invalid();
  const controller = new AbortController(), deadlineAt = Date.now() + timeoutMs; let timer;
  const check = async () => {
    if (!isCurrent()) throw accountChangedError();
    if (controller.signal.aborted || Date.now() >= deadlineAt) throw unavailable();
    const result = await client.auth.getSession();
    if (!isCurrent()) throw accountChangedError();
    if (result.error || !result.data?.session?.access_token) throw sessionExpiredError();
    if (result.data.session.user?.id !== userId) throw accountChangedError();
    return result.data.session.access_token;
  };
  try {return await Promise.race([(async () => {
    const token = await check();
    const response = await fetchWithSessionRecovery({fetchImpl, url: HOME_OFFER_FLOW_ORIGIN + path, accessToken: token, auth: client.auth,
      expectedUserId: userId, signal: controller.signal, deadlineAt, request: {method: body ? 'POST' : 'GET', credentials: 'omit', redirect: 'error',
        headers: {Accept: 'application/json', ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: encoded} : {})}});
    if (response.status === 401) throw sessionExpiredError();
    await check(); const raw = await response.text(); await check();
    if (raw.length > 1048576) throw unavailable();
    let value; try {value = JSON.parse(raw);} catch (_) {throw unavailable();}
    if (response.status === 400) throw ['get_native_disclosure_draft', 'list_native_disclosure_drafts'].includes(body?.action) ? unsupported() : invalid();
    if (response.status === 409 && body?.action === 'update_native_disclosure_draft') throw fail('This disclosure changed while you were editing. Your entries are still here. Reopen the saved disclosure before saving again.', 'disclosure_edit_conflict');
    if (response.status === 409) throw fail('This reference already saved a different document. Open it before continuing.', 'disclosure_reference_conflict');
    if (!response.ok || !plain(value)) throw unavailable();
    return value;
  })(), new Promise((_, reject) => {timer = setTimeout(() => {controller.abort(); reject(unavailable());}, timeoutMs);})]);}
  catch (failure) {if (['account_changed', 'session_expired', 'session_refresh_timeout', 'disclosure_answers_invalid', 'disclosure_edit_conflict', 'disclosure_reference_conflict', 'disclosure_server_version'].includes(failure?.code)) throw failure; throw unavailable();}
  finally {clearTimeout(timer); controller.abort();}
}

const intakeKeys = 'buyerNames,disclosureSourceId,formCode,listingWorkspaceId,propertyAddress,responseData,sellerNames,waterRightsData,waterSourceId';
const optionalId = value => value === null || uuid(value);
const revision = value => text(value, 100) && value.trim();
export function disclosureDraftId(userId, requestId, uuidV5) {
  if (!uuid(userId) || !uuid(requestId) || typeof uuidV5 !== 'function') throw invalid();
  const id = uuidV5(`homeofferflow:seller-disclosure-draft:v1:${userId.toLowerCase()}:${requestId.toLowerCase()}`, '6ba7b811-9dad-11d1-80b4-00c04fd430c8');
  if (!uuid(id)) throw unavailable(); return id.toLowerCase();
}
export function copyDisclosureIntake(value) {
  if (!plain(value) || Object.keys(value).sort().join(',') !== intakeKeys || value.formCode !== 'TREC-55-1'
      || !uuid(value.disclosureSourceId) || !optionalId(value.waterSourceId) || !optionalId(value.listingWorkspaceId)
      || !text(value.propertyAddress, 400) || !value.propertyAddress.trim()) throw invalid();
  for (const key of ['sellerNames', 'buyerNames']) {
    if (!Array.isArray(value[key]) || value[key].length > 2 || key === 'sellerNames' && !value[key].length
        || value[key].some(name => !text(name, 180) || !name.trim())) throw invalid();
  }
  const copy = {...value, disclosureSourceId: value.disclosureSourceId.toLowerCase(), waterSourceId: value.waterSourceId?.toLowerCase() ?? null, listingWorkspaceId: value.listingWorkspaceId?.toLowerCase() ?? null, sellerNames: [...value.sellerNames], buyerNames: [...value.buyerNames]};
  for (const key of ['responseData', 'waterRightsData']) {
    if (!plain(value[key]) || Object.keys(value[key]).length > 1000) throw invalid();
    copy[key] = {};
    for (const [name, answer] of Object.entries(value[key])) {
      if (!text(name, 200) || name.startsWith('_') || ['__proto__', 'constructor', 'prototype'].includes(name)
          || !(typeof answer === 'string' || typeof answer === 'boolean' || Number.isInteger(answer) && Math.abs(answer) <= 9999
            || Array.isArray(answer) && answer.length <= 100 && answer.every(item => typeof item === 'string'))) throw invalid();
      copy[key][name] = Array.isArray(answer) ? [...answer] : answer;
    }
  }
  if (new TextEncoder().encode(JSON.stringify({responseData: copy.responseData, waterRightsData: copy.waterRightsData})).length > 250000) throw invalid();
  return copy;
}
export function projectDisclosureDraft(raw, {userId, draftId} = {}) {
  if (!plain(raw) || !uuid(userId) || !uuid(draftId) || raw.id !== draftId || raw.userId !== userId
      || !revision(raw.sourceRevision) || !['draft', 'ready_for_review', 'sent', 'signed', 'void'].includes(raw.status)
      || typeof raw.editable !== 'boolean' || raw.editable && raw.status !== 'draft'
      || !text(raw.version, 128) || !/(Z|[+-]\d\d:\d\d)$/.test(raw.version) || !Number.isFinite(Date.parse(raw.version))) throw unavailable();
  let intake; try {intake = copyDisclosureIntake(raw.intake);} catch (_) {throw unavailable();}
  if (intake.waterSourceId ? !revision(raw.waterSourceRevision) : raw.waterSourceRevision !== null) throw unavailable();
  return {id: draftId, userId, intake, sourceRevision: raw.sourceRevision, waterSourceRevision: raw.waterSourceRevision,
    status: raw.status, version: raw.version, editable: raw.editable};
}
export async function loadDisclosureSources(client, userId, options) {
  const value = await request(client, userId, '/api/admin-dashboard?scope=approved_brokerage_sources', null, options);
  if (value.nativeDisclosureDraftVersion !== 1) throw unsupported();
  if (!Array.isArray(value.sources) || value.sources.length > 500) throw unavailable();
  const sources = [], seen = new Set();
  for (const row of value.sources) {
    if (!['TREC-55-1', 'TREC-61-0'].includes(row?.form_code)) continue;
    if (!uuid(row.id) || !revision(row.source_revision) || row.status !== 'approved' || row.authorization_attested !== true || seen.has(row.form_code)) throw unavailable();
    seen.add(row.form_code); sources.push({id: row.id, formCode: row.form_code, revision: row.source_revision});
  }
  return sources;
}
export async function saveDisclosureDraft(client, userId, input, {uuidV5, ...options} = {}) {
  if (!plain(input) || Object.keys(input).sort().join(',') !== 'expectedSourceRevision,expectedWaterSourceRevision,intake,requestId'
      || !uuid(input.requestId) || !revision(input.expectedSourceRevision)) throw invalid();
  const intake = copyDisclosureIntake(input.intake);
  if (intake.waterSourceId ? !revision(input.expectedWaterSourceRevision) : input.expectedWaterSourceRevision !== null) throw invalid();
  const draftId = disclosureDraftId(userId, input.requestId, uuidV5);
  const sources = await loadDisclosureSources(client, userId, options);
  if (!sources.some(row => row.id === intake.disclosureSourceId && row.formCode === 'TREC-55-1' && row.revision === input.expectedSourceRevision)
      || intake.waterSourceId && !sources.some(row => row.id === intake.waterSourceId && row.formCode === 'TREC-61-0' && row.revision === input.expectedWaterSourceRevision))
    throw fail('The disclosure source changed. Refresh it before saving.', 'disclosure_source_changed');
  const body = {action: 'create_native_disclosure_draft', nativeDisclosureDraftVersion: 1, ...input, intake};
  const value = await request(client, userId, '/api/admin-dashboard', body, options); version(value);
  const saved = projectDisclosureDraft(value.draft, {userId, draftId});
  const normalized = {...intake, propertyAddress: intake.propertyAddress.trim().split(/\s+/u).join(' '),
    sellerNames: intake.sellerNames.filter(name => name.trim()).map(name => name.trim().split(/\s+/u).join(' ')),
    buyerNames: intake.buyerNames.filter(name => name.trim()).map(name => name.trim().split(/\s+/u).join(' '))};
  const ordered = value => Array.isArray(value) ? value.map(ordered) : plain(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
  if (JSON.stringify(ordered(saved.intake)) !== JSON.stringify(ordered(normalized))) throw unavailable();
  if (saved.intake.disclosureSourceId !== intake.disclosureSourceId || saved.intake.waterSourceId !== intake.waterSourceId
      || saved.sourceRevision !== input.expectedSourceRevision || saved.waterSourceRevision !== input.expectedWaterSourceRevision) throw unavailable();
  return saved;
}
export async function loadDisclosureDraft(client, userId, draftId, options) {
  if (!uuid(draftId)) throw invalid(); draftId = draftId.toLowerCase();
  const value = await request(client, userId, '/api/admin-dashboard', {action: 'get_native_disclosure_draft', nativeDisclosureDraftVersion: 1, draftId}, options); version(value);
  return value.draft === null ? null : projectDisclosureDraft(value.draft, {userId, draftId});
}
const historyStamp = value => {
  if (!text(value, 64) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) throw unavailable();
  // Date.parse keeps milliseconds; preserve remaining database microseconds.
  const fraction = (value.match(/\.(\d+)/)?.[1] || '').padEnd(6, '0');
  return BigInt(Date.parse(value)) * 1000n + BigInt(fraction.slice(3) || '0');
};
export async function loadDisclosureHistory(client, userId, cursor = null, options) {
  if (cursor !== null && (!text(cursor, 512) || !/^[A-Za-z0-9_-]+$/.test(cursor))) throw invalid();
  const value = await request(client, userId, '/api/admin-dashboard', {action: 'list_native_disclosure_drafts', nativeDisclosureHistoryVersion: 1, cursor}, options);
  if (value.nativeDisclosureHistoryVersion !== 1) throw unsupported();
  if (!Array.isArray(value.items) || value.items.length > 25 || value.nextCursor !== null
      && (!text(value.nextCursor, 512) || !/^[A-Za-z0-9_-]+$/.test(value.nextCursor) || value.nextCursor === cursor || value.items.length !== 25)) throw unavailable();
  const seen = new Set(); let previous;
  const items = value.items.map(row => {
    if (!plain(row) || !uuid(row.id) || row.userId !== userId || seen.has(row.id) || !text(row.propertyAddress, 400) || !row.propertyAddress.trim()
        || !Array.isArray(row.sellerNames) || !row.sellerNames.length || row.sellerNames.length > 2 || row.sellerNames.some(name => !text(name, 180) || !name.trim())
        || !['draft', 'ready_for_review', 'sent', 'signed', 'void'].includes(row.status)) throw unavailable();
    const position = historyStamp(row.createdAt); historyStamp(row.version);
    if (previous && (position > previous.time || position === previous.time && row.id >= previous.id)) throw unavailable();
    previous = {time: position, id: row.id}; seen.add(row.id);
    return {id: row.id, userId, propertyAddress: row.propertyAddress, sellerNames: [...row.sellerNames], status: row.status, createdAt: row.createdAt, version: row.version};
  });
  return {items, nextCursor: value.nextCursor};
}

export async function updateDisclosureDraft(client, userId, original, intake, options) {
  const before = projectDisclosureDraft(original, {userId, draftId: original?.id});
  if (!before.editable) throw invalid();
  intake = copyDisclosureIntake(intake);
  if (['disclosureSourceId', 'waterSourceId', 'listingWorkspaceId'].some(key => intake[key] !== before.intake[key])) throw invalid();
  const value = await request(client, userId, '/api/admin-dashboard', {
    action: 'update_native_disclosure_draft', nativeDisclosureDraftVersion: 1,
    draftId: before.id, expectedVersion: before.version, intake,
    expectedSourceRevision: before.sourceRevision, expectedWaterSourceRevision: before.waterSourceRevision,
  }, options); version(value);
  const saved = projectDisclosureDraft(value.draft, {userId, draftId: before.id});
  const normalized = {...intake, propertyAddress: intake.propertyAddress.trim().split(/\s+/u).join(' '),
    sellerNames: intake.sellerNames.filter(name => name.trim()).map(name => name.trim().split(/\s+/u).join(' ')),
    buyerNames: intake.buyerNames.filter(name => name.trim()).map(name => name.trim().split(/\s+/u).join(' '))};
  const ordered = value => Array.isArray(value) ? value.map(ordered) : plain(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
  if (JSON.stringify(ordered(saved.intake)) !== JSON.stringify(ordered(normalized))
      || !saved.editable || saved.version === before.version || saved.sourceRevision !== before.sourceRevision
      || saved.waterSourceRevision !== before.waterSourceRevision) throw unavailable();
  return saved;
}


export async function loadDisclosureReviewProgress(client,userId,draft,options){
  const reviewUnavailable=()=>fail('Seller review progress could not be confirmed. Reopen this disclosure or try again.','disclosure_review_unconfirmed');
  const expected=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
  let value;
  try{value=await request(client,userId,'/api/admin-dashboard',{action:'get_native_disclosure_review_progress',nativeDisclosureReviewVersion:1,draftId:expected.id,expectedVersion:expected.version},options);}
  catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw reviewUnavailable();}
  const states=['complete','verified','viewed','awaiting_review','expired','needs_new_review','not_requested'];
  if(!plain(value)||Object.keys(value).sort().join(',')!=='allSellersReviewed,draftId,expectedVersion,nativeDisclosureReviewVersion,sellers,userId'
      ||value.nativeDisclosureReviewVersion!==1||value.draftId!==expected.id||value.userId!==userId||value.expectedVersion!==expected.version
      ||typeof value.allSellersReviewed!=='boolean'||!Array.isArray(value.sellers)||value.sellers.length!==expected.intake.sellerNames.length)throw reviewUnavailable();
  const sellers=value.sellers.map((row,index)=>{
    if(!plain(row)||Object.keys(row).sort().join(',')!=='index,name,state'||row.index!==index+1||row.name!==expected.intake.sellerNames[index]||!states.includes(row.state))throw reviewUnavailable();
    return{index:row.index,name:row.name,state:row.state};
  });
  if(value.allSellersReviewed!==sellers.every(row=>row.state==='complete'))throw reviewUnavailable();
  return{draftId:expected.id,expectedVersion:expected.version,sellers,allSellersReviewed:value.allSellersReviewed};
}

// Reuses the website's provider-status/CAS update. No creation, resend or reminder.
export async function refreshDisclosureSigningStatus(client,userId,draft,options={}){
  const expected=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
  const unavailable=()=>fail('Signing status could not be confirmed. Reopen this disclosure before checking again.','disclosure_signing_unconfirmed');
  if(!['draft','sent','signed'].includes(expected.status)||expected.editable)throw unavailable();
  const timeoutMs=options.timeoutMs??20000;if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('A positive signing-status timeout is required.');
  const deadline=Date.now()+timeoutMs;
  const check=()=>{if(options.isCurrent&&!options.isCurrent())throw accountChangedError();if(Date.now()>=deadline)throw unavailable();return true;};
  const args=()=>({...options,isCurrent:check,timeoutMs:Math.max(1,deadline-Date.now())});
  const stable=value=>Array.isArray(value)?value.map(stable):plain(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])])):value;
  const content=value=>JSON.stringify(stable({intake:value.intake,sourceRevision:value.sourceRevision,waterSourceRevision:value.waterSourceRevision}));
  try{
    check();const before=await loadDisclosureDraft(client,userId,expected.id,args());check();
    if(!before||JSON.stringify(before)!==JSON.stringify(expected))throw unavailable();
    const value=await request(client,userId,'/api/signwell-status',{sellerDisclosureId:expected.id,action:'refresh_status'},args());check();
    const statuses=['Awaiting Buyer Signature','Viewed','Partially Signed','Buyer Signatures Complete','Declined','Expired','Cancelled','Bounced','Error','Draft - not sent'];
    const row=value?.updatedSellerDisclosure;
    if(value?.ok!==true||value.sellerDisclosureId!==expected.id||value.offerId!==null||value.agreementId!==null||value.customDocumentPackageId!==null
        ||!statuses.includes(value.status)||typeof value.documentId!=='string'||!value.documentId||value.documentId.length>200||/\s/.test(value.documentId)
        ||!plain(row)||row.id!==expected.id||row.agent_user_id!==userId||row.signwell_document_id!==value.documentId||row.signwell_status!==value.status
        ||(value.status==='Buyer Signatures Complete')!==(row.status==='signed'))throw unavailable();
    const saved=await loadDisclosureDraft(client,userId,expected.id,args());check();
    if(!saved||saved.editable||saved.version!==row.updated_at||saved.status!==row.status||content(saved)!==content(expected))throw unavailable();
    return{draft:saved,signingStatus:value.status};
  }catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw unavailable();}
}


export function reviewInvitationRecipients(draft, userId, emails) {
  const expected = projectDisclosureDraft(draft,{userId,draftId:draft?.id});
  if(expected.status!=='draft'||!expected.editable||!Array.isArray(emails)||emails.length!==expected.intake.sellerNames.length)
    throw fail('Enter one email address for each seller.','disclosure_review_recipients');
  const normalized=emails.map(email=>typeof email==='string'?email.trim().toLowerCase():'');
  if(normalized.some(email=>email.length>254||!/^\S+@\S+\.\S+$/.test(email))||new Set(normalized).size!==normalized.length)
    throw fail('Enter a different valid email address for each seller.','disclosure_review_recipients');
  return normalized.map((email,index)=>({name:expected.intake.sellerNames[index],email,index:index+1}));
}

export async function sendDisclosureReviewRequests(client,userId,draft,emails,{beforeSend,...options}={}) {
  const expected=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
  const recipients=reviewInvitationRecipients(expected,userId,emails);
  const uncertain=()=>fail('The review request outcome could not be confirmed. Check seller review progress before any follow-up.','disclosure_review_send_unconfirmed');
  if(typeof beforeSend!=='function')throw uncertain();
  const timeoutMs=options.timeoutMs??20000;
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw TypeError('A positive review-request timeout is required.');
  const deadline=Date.now()+timeoutMs;
  const check=()=>{if(options.isCurrent&&!options.isCurrent())throw accountChangedError();if(Date.now()>=deadline)throw uncertain();return true;};
  const args=()=>({...options,isCurrent:check,timeoutMs:Math.max(1,deadline-Date.now())});
  check();const before=await loadDisclosureDraft(client,userId,expected.id,args());check();
  if(JSON.stringify(before)!==JSON.stringify(expected))throw uncertain();
  await beforeSend();check();
  let value;
  try {value=await request(client,userId,'/api/admin-dashboard',{
    action:'send_native_disclosure_review_requests',nativeDisclosureInvitationVersion:1,
    draftId:expected.id,expectedVersion:expected.version,sellerEmails:recipients.map(row=>row.email)},args());check();}
  catch(error){if(['account_changed','session_expired','session_refresh_timeout'].includes(error?.code))throw error;throw uncertain();}
  if(!plain(value)||Object.keys(value).sort().join(',')!=='deliveryAccepted,draftId,expectedVersion,nativeDisclosureInvitationVersion,recipientCount,userId'
      ||value.nativeDisclosureInvitationVersion!==1||value.draftId!==expected.id||value.userId!==userId||value.expectedVersion!==expected.version
      ||value.recipientCount!==recipients.length||value.deliveryAccepted!==true)throw uncertain();
  const after=await loadDisclosureDraft(client,userId,expected.id,args());check();
  if(JSON.stringify(after)!==JSON.stringify(expected))throw uncertain();
  return{recipientCount:recipients.length,deliveryAccepted:true};
}

// Internal native adapters share the same authenticated, bounded JSON transport.
export function requestDisclosureAction(client,userId,body,options){return request(client,userId,'/api/admin-dashboard',body,options);}
