import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { AGENT_AUTH_CALLBACK_URL } from './auth-redirect.mjs';
export { AGENT_AUTH_CALLBACK_URL } from './auth-redirect.mjs';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function isValidAgentEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

export const GENERIC_SIGN_IN_RESPONSE = 'If this email belongs to a HomeOfferFlow account, check your inbox for a sign-in link. If nothing arrives, check your spam or junk folder, confirm the address, and try again.';
export const SIGN_IN_REQUEST_UNCONFIRMED_RESPONSE = 'We couldn’t confirm whether your sign-in request was received. Check your inbox before trying again; if no link arrives, check your connection and request a new one.';
export const GENERIC_REGISTRATION_RESPONSE = 'Check your inbox for a HomeOfferFlow sign-in link. If an account already uses this email, use the link to sign in. If nothing arrives, check your spam or junk folder before trying again.';
const AUTH_OPERATION_TIMEOUT_MS = 20_000;

function withAuthOperationDeadline(operation, timeoutMs, code) {
  const deadlineMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : AUTH_OPERATION_TIMEOUT_MS;
  let timer;
  const request = Promise.resolve().then(operation);
  const deadline = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      const error = new Error('The secure sign-in request took too long to confirm.');
      error.code = code;
      reject(error);
    }, deadlineMs);
  });
  return Promise.race([request, deadline]).finally(() => clearTimeout(timer));
}

function isAgentAuthCallbackUrl(value) {
  return typeof value === 'string' && value === AGENT_AUTH_CALLBACK_URL;
}

async function requestAgentEmailLink(client, email, redirectTo, { timeoutMs = AUTH_OPERATION_TIMEOUT_MS, createAccount = false } = {}) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!isValidAgentEmail(normalizedEmail)) {
    return { ok: false, cooldown: false, message: 'Enter a valid email address.' };
  }
  if (!isAgentAuthCallbackUrl(redirectTo)) {
    return { ok: false, cooldown: false, message: 'Secure sign-in is not configured on this device.' };
  }

  let request;
  try {
    request = await withAuthOperationDeadline(() => client.auth.signInWithOtp({
      email: normalizedEmail,
      options: { emailRedirectTo: redirectTo, shouldCreateUser: createAccount }
    }), timeoutMs, 'auth_request_timeout');
  } catch (error) {
    // A status-0 failure or deadline has no confirmed Auth result. It may
    // still have reached the server, so do not claim no link was sent; ask the
    // agent to check the inbox before retrying.
    if (error?.code === 'auth_request_timeout' || error instanceof AuthRetryableFetchError && error.status === 0) {
      return { ok: false, cooldown: true, message: SIGN_IN_REQUEST_UNCONFIRMED_RESPONSE };
    }
    // Provider failures keep the neutral response so they cannot disclose
    // whether the address belongs to an account.
  }
  if (request?.error instanceof AuthRetryableFetchError && request.error.status === 0) {
    return { ok: false, cooldown: true, message: SIGN_IN_REQUEST_UNCONFIRMED_RESPONSE };
  }
  return { ok: true, cooldown: true, message: createAccount ? GENERIC_REGISTRATION_RESPONSE : GENERIC_SIGN_IN_RESPONSE };
}

// Returning-agent sign-in can never create an account, including with extra options.
export function requestAgentMagicLink(client,email,redirectTo,options={}) {
  return requestAgentEmailLink(client,email,redirectTo,{timeoutMs:options.timeoutMs,createAccount:false});
}
export function requestAgentRegistrationLink(client,email,redirectTo,{confirmed,timeoutMs}={}) {
  if(confirmed!==true)return Promise.resolve({ok:false,cooldown:false,message:'Confirm account creation and the Terms of Use before continuing.'});
  return requestAgentEmailLink(client,email,redirectTo,{timeoutMs,createAccount:true});
}

export async function completeAgentMagicLink(client, url, { timeoutMs = AUTH_OPERATION_TIMEOUT_MS } = {}) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, message: 'This sign-in link is not valid. Request a new link and try again.' };
  }

  if (parsed.protocol !== 'homeofferflow-agent:' || parsed.hostname !== 'auth' || parsed.pathname !== '/callback') {
    return { ok: false, ignored: true };
  }
  const providerError = parsed.searchParams.get('error_description');
  if (providerError || parsed.searchParams.get('error')) {
    return { ok: false, message: 'That sign-in link expired or could not be confirmed. Request a new link.' };
  }
  const code = parsed.searchParams.get('code');
  if (!code) return { ok: false, message: 'This sign-in link is incomplete. Request a new link and try again.' };

  try {
    const { error } = await withAuthOperationDeadline(
      () => client.auth.exchangeCodeForSession(code), timeoutMs, 'auth_callback_timeout');
    if (error) return { ok: false, message: 'That sign-in link expired or could not be confirmed. Request a new link.' };
    return { ok: true };
  } catch {
    return { ok: false, message: 'That sign-in link expired or could not be confirmed. Request a new link.' };
  }
}
