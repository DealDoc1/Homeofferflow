import { accountChangedError, fetchWithSessionRecovery, sessionExpiredError } from '../auth/session-recovery-fetch.mjs';
import { HOME_OFFER_FLOW_ORIGIN } from '../config/service-origin.mjs';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const IABS_MAX_BYTES = 10 * 1024 * 1024;
const pendingUploads = new Set();
const READ_ERROR = 'Your saved IABS could not be loaded. Try again.';
const UNCERTAIN = 'Your IABS update could not be confirmed. Check your saved IABS, then upload the same PDF again if needed.';
const pdfBytes = bytes => bytes instanceof Uint8Array && bytes.length >= 5 && bytes.length <= IABS_MAX_BYTES && [37,80,68,70,45].every((b,i) => bytes[i] === b);

export function validateIabsSelection(name, bytes) {
  if (typeof name !== 'string' || !name.trim() || name.length > 180 || /[\x00-\x1f\x7f]/u.test(name) || !/\.pdf$/i.test(name.trim())) throw new Error('Choose your brokerage-approved IABS PDF.');
  if (!pdfBytes(bytes)) throw new Error('Choose a readable PDF up to 10 MB.');
  return { name: name.trim(), bytes };
}
export function projectIabsDocument(row, userId) {
  if (row === null) return null;
  if (!row || !UUID.test(row.id || '') || row.user_id !== userId || row.document_type !== 'iabs' || row.storage_bucket !== 'agent-documents' || row.storage_path !== `${userId}/iabs.pdf` || row.mime_type !== 'application/pdf' || !Number.isInteger(row.byte_size) || row.byte_size < 1 || row.byte_size > IABS_MAX_BYTES || typeof row.updated_at !== 'string' || !Number.isFinite(Date.parse(row.updated_at)) || typeof row.original_filename !== 'string') throw new Error(READ_ERROR);
  return { id: row.id, original_filename: row.original_filename.slice(0,180), byte_size: row.byte_size, updated_at: row.updated_at };
}
const sameDocument = (a,b) => a === null && b === null || !!a && !!b && a.id === b.id && a.updated_at === b.updated_at && a.byte_size === b.byte_size;

async function operation(client, userId, task, { fetchImpl = fetch, apiBaseUrl = HOME_OFFER_FLOW_ORIGIN, storageBaseUrl, publicKey, isCurrent = () => true, timeoutMs = 45_000 } = {}) {
  if (!client?.auth || !UUID.test(userId || '')) throw sessionExpiredError();
  const api = new URL(apiBaseUrl);
  if (api.protocol !== 'https:' || api.username || api.password) throw new Error('A secure IABS connection is required.');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TypeError('A positive IABS timeout is required.');
  const controller = new AbortController(), deadlineAt = Date.now() + timeoutMs; let timer;
  const check = async () => {
    if (!isCurrent()) throw accountChangedError();
    if (controller.signal.aborted || Date.now() >= deadlineAt) throw new Error(READ_ERROR);
    const {data,error} = await client.auth.getSession();
    if (error || !data?.session?.access_token) throw sessionExpiredError();
    if (data.session.user?.id !== userId || !isCurrent()) throw accountChangedError();
    if (controller.signal.aborted || Date.now() >= deadlineAt) throw new Error(READ_ERROR);
    return data.session.access_token;
  };
  const request = async (url, init, binary = false) => {
    const accessToken = await check();
    const r = await fetchWithSessionRecovery({ fetchImpl, url: url.toString(), request: init, auth: client.auth, accessToken, expectedUserId: userId, signal: controller.signal, deadlineAt });
    if (r.status === 401) throw sessionExpiredError();
    if (!r.ok) throw new Error(READ_ERROR);
    let value;
    if (binary) {
      if (String(r.headers?.get?.('content-type') || '').split(';')[0].trim().toLowerCase() !== 'application/pdf') throw new Error(READ_ERROR);
      value = new Uint8Array(await r.arrayBuffer());
      if (!pdfBytes(value)) throw new Error(READ_ERROR);
    } else value = await r.json();
    await check(); return value;
  };
  const apiRequest = body => request(new URL(body ? '/api/admin-dashboard' : '/api/admin-dashboard?scope=agent_iabs_profile', api), { method: body ? 'POST' : 'GET', headers: {'Content-Type':'application/json'}, ...(body ? {body:JSON.stringify(body)} : {}) });
  const storageUrl = path => {
    const base = new URL(storageBaseUrl);
    if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash || !publicKey) throw new Error('Private IABS storage is unavailable.');
    return new URL(path,base);
  };
  const work = task({check,request,apiRequest,storageUrl,publicKey});
  try { return await Promise.race([work,new Promise((_,reject) => {timer=setTimeout(()=>{controller.abort();reject(new Error(READ_ERROR));},timeoutMs);})]); }
  catch(error) { if (['account_changed','session_expired','session_refresh_timeout','iabs_changed'].includes(error?.code)) throw error; throw new Error(READ_ERROR); }
  finally {clearTimeout(timer);}
}
export function loadIabsProfile(client,userId,options) {
  return operation(client,userId,async ({apiRequest}) => projectIabsDocument((await apiRequest()).document,userId),options);
}
export function downloadIabsProfile(client,userId,expected,options) {
  return operation(client,userId,async ({apiRequest,request,storageUrl,publicKey}) => {
    const current=projectIabsDocument((await apiRequest()).document,userId);
    if (!current || !sameDocument(current,expected)) throw Object.assign(new Error('Your saved IABS changed. Refresh it before opening the PDF.'),{code:'iabs_changed'});
    const bytes=await request(storageUrl(`/storage/v1/object/authenticated/agent-documents/${userId}/iabs.pdf`),{method:'GET',headers:{apikey:publicKey}},true);
    const after=projectIabsDocument((await apiRequest()).document,userId);
    if (!sameDocument(current,after) || bytes.length !== current.byte_size) throw new Error(READ_ERROR);
    return bytes;
  },options);
}
export async function uploadIabsProfile(client,userId,selection,expected,options) {
  selection = validateIabsSelection(selection?.name,selection?.bytes);
  if (pendingUploads.has(userId)) throw new Error('An IABS upload is already in progress. Wait for it to finish.');
  pendingUploads.add(userId); let attempted = false;
  try {return await operation(client,userId,async ({apiRequest,request,storageUrl,publicKey}) => {
    const before=projectIabsDocument((await apiRequest()).document,userId);
    if (!sameDocument(before,expected)) throw Object.assign(new Error('Your saved IABS changed. Refresh it and confirm the replacement again.'),{code:'iabs_changed'});
    const {upload}=await apiRequest({action:'prepare_agent_iabs_upload',content_type:'application/pdf',size_bytes:selection.bytes.length});
    if (upload?.bucket !== 'agent-documents' || upload?.path !== `${userId}/iabs.pdf` || typeof upload?.token !== 'string' || !upload.token) throw new Error(READ_ERROR);
    const url=storageUrl(`/storage/v1/object/upload/sign/agent-documents/${userId}/iabs.pdf`);url.searchParams.set('token',upload.token);
    attempted=true;
    await request(url,{method:'PUT',headers:{apikey:publicKey,'Content-Type':'application/pdf','cache-control':'max-age=0','x-upsert':'true'},body:selection.bytes});
    const saved=projectIabsDocument((await apiRequest({action:'save_agent_iabs_metadata',original_filename:selection.name,byte_size:selection.bytes.length})).document,userId);
    if (!saved || saved.byte_size !== selection.bytes.length || saved.original_filename !== selection.name) throw new Error(READ_ERROR);
    return saved;
  },options);} catch(error) {
    if (attempted && !['account_changed','session_expired'].includes(error?.code)) throw Object.assign(new Error(UNCERTAIN),{code:'iabs_save_unconfirmed'});
    throw error;
  } finally {pendingUploads.delete(userId);}
}

export async function removeIabsProfile(client,userId,expected,options) {
  if (!expected || !UUID.test(expected.id || '')) throw new Error('Refresh your saved IABS before removing it.');
  if (pendingUploads.has(userId)) throw new Error('An IABS update is already in progress. Wait for it to finish.');
  pendingUploads.add(userId); let attempted = false;
  try { return await operation(client,userId,async ({apiRequest,request,storageUrl,publicKey}) => {
    const before=projectIabsDocument((await apiRequest()).document,userId);
    if (!sameDocument(before,expected)) throw Object.assign(new Error('Your saved IABS changed. Refresh it and confirm removal again.'),{code:'iabs_changed'});
    attempted=true;
    await request(storageUrl('/storage/v1/object/agent-documents'),{method:'DELETE',headers:{apikey:publicKey,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[`${userId}/iabs.pdf`]})});
    const metadata=storageUrl('/rest/v1/hof_agent_documents');
    metadata.search=new URLSearchParams({user_id:`eq.${userId}`,document_type:'eq.iabs',id:`eq.${before.id}`,updated_at:`eq.${before.updated_at}`,select:'id'}).toString();
    const removed=await request(metadata,{method:'DELETE',headers:{apikey:publicKey,Prefer:'return=representation'}});
    if (!Array.isArray(removed) || removed.length !== 1 || removed[0]?.id !== before.id) throw new Error(READ_ERROR);
    if (projectIabsDocument((await apiRequest()).document,userId) !== null) throw new Error(READ_ERROR);
    return null;
  },options); } catch(error) {
    if (attempted && !['account_changed','session_expired'].includes(error?.code)) throw Object.assign(new Error('IABS removal could not be confirmed. Check your saved IABS before trying again.'),{code:'iabs_remove_unconfirmed'});
    throw error;
  } finally {pendingUploads.delete(userId);}
}
