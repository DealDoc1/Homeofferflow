import {accountChangedError, sessionExpiredError} from '../auth/session-recovery-fetch.mjs';
import {captureNativePackageDetails, projectNativePackageDraft} from '../api/custom-document-packages.mjs';

const lanes = new WeakMap();
const valid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) && value !== '00000000-0000-0000-0000-000000000000';
const fail = (message, code) => Object.assign(new Error(message), {code, customerSafe: true});
const uncertain = () => fail('The package could not be confirmed. Check the same save reference before starting another.', 'package_save_unconfirmed');
const storageFailure = () => fail('Secure storage could not confirm the package reference. Retry this check before starting another.', 'package_reference_storage');
const publicCodes = new Set(['package_save_unconfirmed', 'package_reference_storage', 'package_server_version', 'package_reference_conflict', 'package_details_invalid', 'package_selection_invalid', 'package_already_saved']);
function safeFailure(failure) {
  if (failure?.code === 'account_changed') return accountChangedError();
  if (failure?.code === 'session_expired') return sessionExpiredError();
  if (failure?.code === 'session_refresh_timeout') return fail('Refreshing your sign-in took too long. Retry this check.', failure.code);
  return failure?.customerSafe === true && publicCodes.has(failure.code) ? failure : uncertain();
}

export function createPackageCreateRecovery({storage, laneOwner = storage, createRequestId, verifyCapabilities, createDraft, loadAttempt, timeoutMs = 30000}) {
  if (!storage?.getItem || !storage?.setItem || !storage?.removeItem || !laneOwner || !['object', 'function'].includes(typeof laneOwner) || [createRequestId, verifyCapabilities, createDraft, loadAttempt].some(fn => typeof fn !== 'function') || !Number.isFinite(timeoutMs) || timeoutMs <= 0) throw TypeError('Complete package recovery adapters are required.');
  if (!lanes.has(laneOwner)) lanes.set(laneOwner, new Map());
  const pending = lanes.get(laneOwner), acknowledged = new Set();
  function operate(context, task) {
    if (!valid(context?.userId) || typeof context.isCurrent !== 'function') return Promise.reject(uncertain());
    const userId = context.userId.toLowerCase(), key = 'hof.package-create.' + userId;
    if (pending.has(key)) return Promise.reject(fail('A package request is already in progress. Wait for its result.', 'package_request_pending'));
    let active = true, timer;
    const check = () => {if (!active) throw uncertain(); if (!context.isCurrent()) throw accountChangedError();};
    const read = async () => {
      check(); let value; try {value = await storage.getItem(key);} catch (_) {throw storageFailure();} check();
      if (value === null) return null;
      if (!valid(value)) throw storageFailure();
      return value.toLowerCase();
    };
    const guards = {isCurrent: () => {check(); return true;}};
    const lookup = async requestId => {
      check(); const result = await loadAttempt(userId, requestId, guards); check();
      return result === null ? null : projectNativePackageDraft(result, {userId, requestId});
    };
    const work = Promise.resolve().then(() => task({userId, key, check, read, lookup, guards})).catch(failure => {throw safeFailure(failure);});
    const result = Promise.race([work, new Promise((_, reject) => {timer = setTimeout(() => {active = false; reject(uncertain());}, timeoutMs);})])
      .finally(() => {active = false; clearTimeout(timer);});
    pending.set(key, result);
    // Timed-out noncancellable storage/network work retains its lane until it
    // actually settles. Another flow cannot replace a still-changing UUID.
    work.finally(() => {if (pending.get(key) === result) pending.delete(key);}).catch(() => {});
    return result;
  }
  return Object.freeze({
    save(context, input) {
      let details; try {details = captureNativePackageDetails(input);} catch (failure) {return Promise.reject(safeFailure(failure));}
      return operate(context, async ({userId, key, check, read, lookup, guards}) => {
        if (acknowledged.has(key)) throw fail('This package was saved. Open it before starting another.', 'package_already_saved');
        let requestId = await read();
        if (!requestId) {
          const capabilities = await verifyCapabilities(userId, guards); check();
          if (capabilities?.nativePackageDraftVersion !== 1 || capabilities.createRequestRecovery !== true || capabilities.clientDetailsVersion !== 1) throw fail('This server cannot confirm native package saving. Your drafts are unchanged.', 'package_server_version');
          requestId = createRequestId(); if (!valid(requestId)) throw storageFailure(); requestId = requestId.toLowerCase();
          try {await storage.setItem(key, requestId);} catch (_) {throw storageFailure();} check();
          if (await read() !== requestId) throw storageFailure();
        }
        const existing = await lookup(requestId);
        if (existing) return {kind: 'saved_package', requestId, package: existing, recovered: true};
        try {
          check(); const saved = await createDraft(userId, {requestId, ...details}, guards); check();
          return {kind: 'saved_package', requestId, package: projectNativePackageDraft(saved, {userId, requestId}), recovered: false};
        } catch (failure) {
          // A single owned read can resolve a lost client reply. No second
          // create call, replacement UUID or automatic mutation is permitted.
          const recovered = await lookup(requestId);
          if (recovered) return {kind: 'saved_package', requestId, package: recovered, recovered: true};
          throw failure;
        }
      });
    },
    recover(context) {
      return operate(context, async ({read, lookup}) => {
        const requestId = await read(); if (!requestId) return {kind: 'none'};
        const saved = await lookup(requestId);
        return saved ? {kind: 'saved_package', requestId, package: saved, recovered: true} : {kind: 'not_found', requestId};
      });
    },
    acknowledgeVisible(context, input) {
      let visible;
      try {visible = projectNativePackageDraft(input, {userId: context?.userId?.toLowerCase()});}
      catch {return Promise.reject(uncertain());}
      return operate({userId: context?.userId, isCurrent: context?.isCurrent}, async ({key, check, read, lookup}) => {
        const stored = await read();
        if (stored === null || stored !== visible.requestId) return {acknowledged: false};
        const saved = await lookup(stored);
        if (!saved || JSON.stringify(saved) !== JSON.stringify(visible)) throw uncertain();
        if (await read() !== stored) throw uncertain();
        acknowledged.add(key);
        try {await storage.removeItem(key);} catch {throw storageFailure();} check();
        if (await read() !== null) throw storageFailure();
        return {acknowledged: true, id: saved.id};
      });
    },
    // Only call after the owned package is visibly open. Keep the reference if
    // its ID/version changed, it disappeared, or cleanup cannot be confirmed.
    acknowledge(context, {requestId, packageId, expectedVersion} = {}) {
      return operate(context, async ({key, check, read, lookup}) => {
        if (!valid(requestId) || !valid(packageId) || !Number.isInteger(expectedVersion) || expectedVersion < 1) throw uncertain();
        const stored = await read();
        if (stored !== requestId.toLowerCase() && !(stored === null && acknowledged.has(key))) throw uncertain();
        const saved = await lookup(requestId.toLowerCase());
        if (!saved || saved.id !== packageId.toLowerCase() || saved.version !== expectedVersion) throw uncertain();
        // Block this flow from starting another package before noncancellable
        // cleanup begins, including if cleanup later times out but succeeds.
        acknowledged.add(key);
        if (stored !== null) {try {await storage.removeItem(key);} catch (_) {throw storageFailure();} check();}
        if (await read() !== null) throw storageFailure();
        return {id: saved.id};
      });
    },
  });
}
