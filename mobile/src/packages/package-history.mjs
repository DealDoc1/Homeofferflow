import {matchesDocumentSearch} from './document-search.mjs';
import {projectNativePackageDraft, projectNativePackageSummary} from '../api/custom-document-packages.mjs';
const clone = value => JSON.parse(JSON.stringify(value));
export function packageHistoryStatus(row) {
  if (row.status === 'signed') return 'Signed';
  if (row.status === 'void') return 'Request ended';
  if (row.sent || row.status === 'sent') return 'Sent for signatures';
  if (row.deliveryTracked) return 'Saved signing request';
  if (row.deliveryReserved) return 'Check signing status';
  return row.status === 'failed' ? 'Needs review' : 'Draft — not sent';
}
export function filterPackageHistory(rows, query) {
  return rows.filter(row => matchesDocumentSearch(
    [row.transaction, ...row.clientNames, row.propertyAddress, ...row.documents, packageHistoryStatus(row)], query));
}
export function createPackageHistory({userId, services, isCurrent}) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(userId || '') || typeof isCurrent !== 'function'
      || typeof services?.loadPage !== 'function' || typeof services?.loadSaved !== 'function') throw TypeError('Owned package history adapters are required.');
  let active = true, busy = false, generation = 0;
  const listeners = new Set(), current = () => active && isCurrent();
  const empty = () => ({phase: 'idle', packages: [], query: '', hasMore: false, nextCursor: null, error: null, stale: false, openingId: null});
  let state = empty();
  const snapshot = () => current() ? {...clone(state), busy, visible: filterPackageHistory(state.packages, state.query)} : {...empty(), phase: 'inactive', busy: false, visible: []};
  const emit = () => {if (current()) for (const fn of listeners) try {fn(snapshot());} catch { /* Observers cannot change saved work. */ }};
  const page = async more => {
    if (!current() || busy || more && (!state.hasMore || !state.nextCursor)) return false;
    busy = true; const token = ++generation, before = more ? clone(state.nextCursor) : null;
    state.error = null; if (!more) state.phase = 'loading'; emit();
    try {
      const result = await services.loadPage(before); if (!current() || token !== generation) return false;
      if (!Array.isArray(result?.packages) || typeof result.hasMore !== 'boolean' || result.hasMore !== (result.nextCursor !== null)) throw Error('Unconfirmed page.');
      const rows = result.packages.map(row => projectNativePackageSummary(row, userId));
      const merged = new Map((more ? state.packages : []).map(row => [row.id, row]));
      for (const row of rows) {
        const prior = merged.get(row.id);
        if (!prior || row.version >= prior.version) merged.set(row.id, row);
      }
      state = {...state, phase: 'ready', packages: [...merged.values()], hasMore: result.hasMore, nextCursor: clone(result.nextCursor), stale: false}; return true;
    } catch {
      if (current() && token === generation) {
        state.phase = state.packages.length ? 'ready' : 'error'; state.stale = !more && state.packages.length > 0;
        state.error = more ? 'Older packages could not be loaded. Your list is kept. Try again.' : 'Saved packages could not be refreshed. Try again. Opening a listed package checks its current state.';
      }
      return false;
    } finally {if (current() && token === generation) {busy = false; emit();}}
  };
  return Object.freeze({isCurrent: current, getSnapshot: snapshot,
    subscribe(fn) {listeners.add(fn); return () => listeners.delete(fn);},
    load: () => page(false), loadMore: () => page(true),
    setQuery(value) {if (!current() || typeof value !== 'string') return false; state.query = value.slice(0, 180); emit(); return true;},
    async open(packageId, onOpen) {
      if (!current() || busy || !state.packages.some(row => row.id === packageId) || typeof onOpen !== 'function') return false;
      busy = true; const token = ++generation; state.openingId = packageId; state.error = null; emit();
      try {
        const raw = await services.loadSaved(packageId); if (!current() || token !== generation) return false;
        const saved = projectNativePackageDraft(raw, {userId, packageId});
        const kind = saved.sent || saved.deliveryTracked || saved.deliveryReserved || ['sent', 'signed', 'void'].includes(saved.status) ? 'delivery' : 'preparation';
        const accepted = await onOpen({kind, package: saved}); if (!current() || token !== generation) return false;
        if (accepted === false) throw Error('The package could not open.'); return true;
      } catch {
        if (current() && token === generation) state.error = 'This package could not be opened. Refresh the list and try again. Nothing was sent or changed.';
        return false;
      } finally {if (current() && token === generation) {busy = false; state.openingId = null; emit();}}
    },
    dispose() {active = false; generation++; busy = false; listeners.clear(); state = empty();}
  });
}
