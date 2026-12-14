import {projectNativePackageReview, projectNativePackageDraft} from '../api/custom-document-packages.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
// PDF byte lengths may vary on regeneration; legal content/source/signers and
// the exact saved package must remain the same throughout visible review.
const identity = review => JSON.stringify({...review, documents: review.documents.map(({byteLength, ...row}) => row)});

export function createPackageDocumentReview({userId, input, services, isCurrent, projectReview = projectNativePackageReview}) {
  if (typeof userId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(userId)
      || typeof isCurrent !== 'function' || typeof projectReview !== 'function' || !services?.loadReview || !services?.loadPdf || !services?.preview || !services?.clearPreview) {
    throw TypeError('Owned package review and native PDF adapters are required.');
  }
  const context = clone(input); let active = true, busy = false, review = null, continued = false, disposal = null;
  let state = {phase: 'idle', viewed: [], cleanupPending: [], error: null, outputMessage: null}; const listeners = new Set();
  const current = () => active && isCurrent();
  const snapshot = () => ({...clone(state), busy, continued, review: review ? clone(review) : null,
    canContinue: state.phase === 'ready' && !!review && state.viewed.length === review.documents.length && !continued});
  const emit = () => {if (current()) for (const listener of listeners) try {listener(snapshot());} catch { /* UI observers do not change saved work. */ }};
  const run = async task => {if (!current() || busy) return false; busy = true; emit(); try {return await task();} finally {busy = false; emit();}};
  const read = async () => {
    const raw = await services.loadReview(clone(context));
    if (!current()) throw Error('The account changed.');
    return projectReview({...raw, nativePackageReviewVersion: 1}, userId, context);
  };
  const unchanged = async (full = false) => {
    let same;
    if (!full && services.loadSaved && review) {
      const row = await services.loadSaved(context.packageId);
      if (!current()) return false;
      const saved = projectNativePackageDraft(row, {userId, packageId: context.packageId});
      same = JSON.stringify(saved) === JSON.stringify(review.package);
    } else {
      const latest = await read(); same = !!review && identity(latest) === identity(review);
    }
    if (!same) {
      review = null; continued = false;
      state = {phase: 'changed', viewed: [], cleanupPending: [], outputMessage: null, error: 'This package changed. Reload its documents and review them again.'};
      await services.clearPreview(); return false;
    }
    return current();
  };
  const acknowledgeViewed = async documentIndex => {
    if (!services.acknowledgeViewed) return true;
    try {
      if (!current() || !state.viewed.includes(documentIndex) || !await unchanged()) return false;
      const result = await services.acknowledgeViewed({review: clone(review), documentIndex, isCurrent: current});
      if (!current()) return false;
      if (typeof result?.acknowledged !== 'boolean' || result.acknowledged && result.id !== review.documents[documentIndex].sourceId) throw Error('Saved form unconfirmed.');
      state.cleanupPending = state.cleanupPending.filter(index => index !== documentIndex); state.error = state.cleanupPending.length ? 'The PDF opened. Its saved-form check did not finish. Retry the check or continue with this package.' : null; return true;
    } catch {
      if (current() && state.phase !== 'changed') {
        state.cleanupPending = [...new Set([...state.cleanupPending, documentIndex])];
        state.error = 'The PDF opened. Its saved-form check did not finish. Retry the check or continue with this package.';
      }
      return false;
    }
  };
  return Object.freeze({
    isCurrent: current, getSnapshot: snapshot,
    subscribe(listener) {listeners.add(listener); return () => listeners.delete(listener);},
    load() {return run(async () => {
      review = null; continued = false; state = {phase: 'loading', viewed: [], cleanupPending: [], error: null, outputMessage: null}; emit();
      try {await services.clearPreview(); if (!current()) return false; review = await read();
        state.phase = 'ready'; return true;
      } catch {review = null; if (current()) state = {phase: 'error', viewed: [], cleanupPending: [], outputMessage: null,
        error: 'The package documents could not be confirmed. Your saved forms are unchanged. Reload to try again.'}; return false;}
    });},
    open(documentIndex, action = 'preview') {return run(async () => {
      if (state.phase !== 'ready' || !review || !Number.isInteger(documentIndex) || documentIndex < 0
          || documentIndex >= review.documents.length || !['preview', 'print', 'share'].includes(action) || continued) return false;
      let bytes; state.error = null; state.outputMessage = null;
      try {
        if (!await unchanged()) return false;
        bytes = await services.loadPdf(clone(review), documentIndex);
        if (!current()) return false;
        if (!(bytes instanceof Uint8Array) || ![37, 80, 68, 70, 45].every((value, index) => bytes[index] === value)) throw Error('PDF unavailable.');
        if (!await unchanged()) return false;
        const result = await services.preview({bytes, action, isCurrent: current});
        if (!current() || !await unchanged()) return false;
        if (action === 'preview') {
          if (result?.opened !== true) throw Error('The viewer did not confirm opening.');
          state.viewed = [...new Set([...state.viewed, documentIndex])];
          await acknowledgeViewed(documentIndex);
          if (!current()) return false;
        } else {
          if (result?.dialogOpened !== true) throw Error('The output dialog did not open.');
          state.outputMessage = action === 'print' ? 'Check your device or printer to confirm printing. Nothing was sent for signature.'
            : 'Sharing options opened. Confirm any save or delivery in the app you choose.';
        }
        return true;
      } catch {if (current() && state.phase !== 'changed') state.error = 'The PDF could not be opened. Try again; your saved forms and signing status are unchanged.'; return false;}
      finally {bytes?.fill?.(0);}
    });},
    confirmViewed(documentIndex) {return run(async () => {
      if (state.phase !== 'ready' || continued || !Number.isInteger(documentIndex) || !state.cleanupPending.includes(documentIndex)) return false;
      return acknowledgeViewed(documentIndex);
    });},
    continue(onContinue) {return run(async () => {
      if (!snapshot().canContinue || typeof onContinue !== 'function') return false;
      try {
        if (!await unchanged(true)) return false;
        const accepted = await onContinue({review: clone(review), viewedDocuments: [...state.viewed]});
        if (!current() || accepted === false) return false;
        continued = true; return true;
      } catch (failure) {
        if (current()) {
          if (failure?.code === 'package_reference_conflict') {
            state = {phase: 'changed', viewed: [], cleanupPending: [], outputMessage: null, error: 'This saved request changed. Go back and check its status before reviewing again.'};
          } else state.error = 'The next step could not be opened. Your package remains saved; try again.';
        }
        return false;
      }
    });},
    dispose() {if (disposal) return disposal; active = false; review = null; listeners.clear(); state = {phase: 'closed', viewed: [], cleanupPending: [], error: null, outputMessage: null};
      disposal = Promise.resolve().then(() => services.clearPreview()); return disposal;}
  });
}
