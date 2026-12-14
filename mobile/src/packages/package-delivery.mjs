import {projectNativePackageReview, projectNativePackageDelivery, projectNativePackageRecoveryReview} from '../api/custom-document-packages.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
const context = review => ({...Object.fromEntries(['packageId', 'expectedVersion', 'agreementIds', 'disclosureIds'].map(key => [key, clone(review[key])])),
  ...(review.nativePackageRecoveryVersion === 1 ? {expectedDocumentId: review.documentId, expectedRequestFingerprint: review.requestFingerprint} : {})});
const identity = review => JSON.stringify({...review, documents: review.documents.map(({byteLength, ...row}) => row)});

// This model never retries Send, clears a creation claim or acknowledges source
// references. A resumed UUID can check status without reconstructing contacts.
export function createPackageDelivery({userId, packageId, receipt = null, services, isCurrent}) {
  if (!uuid(userId) || !uuid(packageId) || typeof isCurrent !== 'function'
      || ['loadAttempt', 'checkAttempt', 'loadReview', 'send'].some(key => typeof services?.[key] !== 'function')) throw TypeError('Owned package delivery adapters are required.');
  let review = null, viewedDocuments = [];
  if (receipt !== null) {
    const project = receipt.review?.nativePackageRecoveryVersion === 1 ? projectNativePackageRecoveryReview : projectNativePackageReview;
    review = project({...receipt.review, nativePackageReviewVersion: 1}, userId, context(receipt.review));
    if (review.packageId !== packageId || !Array.isArray(receipt.viewedDocuments)
        || receipt.viewedDocuments.some(value => !Number.isInteger(value))
        || JSON.stringify([...receipt.viewedDocuments].sort((a, b) => a - b)) !== JSON.stringify(review.documents.map(row => row.index))) throw TypeError('Open every package PDF before signing confirmation.');
    viewedDocuments = [...receipt.viewedDocuments];
  }
  const recovery = review?.nativePackageRecoveryVersion === 1;
  if (recovery && (typeof services.loadRecoveryReview !== 'function' || typeof services.recover !== 'function')) throw TypeError('Saved-request recovery adapters are required.');
  let active = true, busy = false, submitted = false, attempt = null, completed = false, disposal = null;
  let state = {phase: 'idle', confirmed: false, error: null}; const listeners = new Set();
  const current = () => active && isCurrent();
  const snapshot = () => !current() ? {phase: 'inactive', busy: false, confirmed: false, review: null, attempt: null,
    canSend: false, canReview: false, submitted: false, error: null} : {...state, busy, submitted, completed,
    review: review ? clone(review) : null, attempt: attempt ? clone(attempt) : null, recovery,
    canSend: ['confirm', 'confirm_recovery'].includes(state.phase) && state.confirmed && !busy && !submitted,
    canReview: ['confirm', 'confirm_recovery', 'unavailable'].includes(state.phase) && !submitted && !busy,
    completedAvailable: state.phase === 'signed' && typeof services.loadCompletedPdf === 'function' && typeof services.preview === 'function',
    canOpenCompleted: state.phase === 'signed' && !busy && typeof services.loadCompletedPdf === 'function' && typeof services.preview === 'function',
    canRecover: state.phase === 'draft' && !busy && typeof services.loadRecoveryReview === 'function'
      && typeof services.recover === 'function' && !!(attempt?.recoverySelection || review)};
  const emit = () => {if (current()) for (const listener of listeners) try {listener(snapshot());} catch { /* Observers cannot send or change saved work. */ }};
  const run = async task => {if (!current() || busy) return false; busy = true; emit(); try {return await task();} finally {busy = false; emit();}};
  const project = raw => projectNativePackageDelivery({...raw, nativePackageDeliveryVersion: 1}, userId, packageId);
  const saved = async () => {
    const raw = await services.loadAttempt(packageId); if (!current()) throw Error('The account changed.');
    const value = project(raw);
    if (value.statusSource !== 'saved' || value.providerRequestCreated || value.testMode !== null) throw Error('Saved status unconfirmed.');
    return value;
  };
  const adopt = value => {
    attempt = value; state.confirmed = false;
    if (review && value.packageFingerprint !== null && value.packageFingerprint !== review.packageFingerprint) {
      state = {phase: 'changed', confirmed: false, error: 'This saved attempt differs from the documents you reviewed. Close and reopen the current package.'}; return false;
    }
    state.phase = value.state === 'no_saved_attempt' ? submitted ? 'uncertain' : 'needs_review' : value.state;
    state.error = value.state === 'no_saved_attempt' && submitted ? 'Delivery is unconfirmed. Check this same saved package before requesting signatures again.' : null;
    return true;
  };
  const samePackage = value => !!review && JSON.stringify(value.package) === JSON.stringify(review.package);
  return Object.freeze({
    isCurrent: current, getSnapshot: snapshot,
    subscribe(listener) {listeners.add(listener); return () => listeners.delete(listener);},
    load() {return run(async () => {
      state = {phase: 'loading', confirmed: false, error: null}; emit();
      try {
        const value = await saved(); if (!adopt(value)) return false;
        if (submitted || !review || (recovery ? value.state !== 'draft' : value.state !== 'no_saved_attempt')) return true;
        if (recovery && value.documentId !== review.documentId) throw Error('The saved provider ID changed.');
        if (!samePackage(value)) {state = {phase: 'changed', confirmed: false, error: 'The saved package changed. Close it and review its current documents again.'}; return false;}
        const raw = await (recovery ? services.loadRecoveryReview : services.loadReview)(context(review)); if (!current()) return false;
        const latest = (recovery ? projectNativePackageRecoveryReview : projectNativePackageReview)({...raw, nativePackageReviewVersion: 1}, userId, context(review));
        // Availability can change without changing a document. Never keep a
        // send button enabled when the server disabled signing in the meantime.
        if (identity({...latest, combinedSigningAvailable: review.combinedSigningAvailable}) !== identity(review)) {
          state = {phase: 'changed', confirmed: false, error: 'The documents or signers changed. Close the package and review the current PDFs before sending.'}; return false;
        }
        state.phase = latest.combinedSigningAvailable ? recovery ? 'confirm_recovery' : 'confirm' : 'unavailable'; return true;
      } catch {if (current()) state = {phase: 'uncertain', confirmed: false, error: 'The saved signing attempt could not be confirmed. Check its status before sending.'}; return false;}
    });},
    setConfirmed(value) {
      if (!current() || busy || submitted || !['confirm', 'confirm_recovery'].includes(state.phase) || typeof value !== 'boolean') return false;
      state.confirmed = value; emit(); return true;
    },
    send() {return run(async () => {
      if (!['confirm', 'confirm_recovery'].includes(state.phase) || !state.confirmed || submitted || !review) return false;
      try {
        const value = await saved();
        if (value.state !== (recovery ? 'draft' : 'no_saved_attempt')) {adopt(value); return false;}
        if (recovery && (value.documentId !== review.documentId || value.packageFingerprint !== review.requestFingerprint)) throw Error('The saved request changed.');
        if (!samePackage(value)) {state = {phase: 'changed', confirmed: false, error: 'The saved package changed. Review its current documents before sending.'}; return false;}
        submitted = true; state = {phase: 'sending', confirmed: false, error: null}; emit();
        const raw = await (recovery ? services.recover : services.send)(clone(review), {confirmed: true, viewedDocuments: [...viewedDocuments]});
        if (!current()) return false;
        const valueSent = project(raw);
        if (valueSent.statusSource !== 'send' || !['sent', 'signed', 'void'].includes(valueSent.state)
            || valueSent.packageFingerprint !== review.packageFingerprint || valueSent.package.version <= review.expectedVersion
            || typeof valueSent.testMode !== 'boolean' || valueSent.providerRequestCreated !== !valueSent.recovered
            || recovery && (valueSent.documentId !== review.documentId || valueSent.recovered !== true || valueSent.providerRequestCreated !== false)
            || ['requestId', 'transaction', 'documents', 'clientInfo'].some(key => JSON.stringify(valueSent.package[key]) !== JSON.stringify(review.package[key]))) throw Error('Receipt unconfirmed.');
        return adopt(valueSent);
      } catch {if (current()) state = {phase: 'uncertain', confirmed: false, error: 'Delivery could not be confirmed. Check this saved attempt; do not repeat Send.'}; return false;}
    });},
    reviewSaved(onReview) {return run(async () => {
      if (state.phase !== 'draft' || typeof onReview !== 'function' || typeof services.loadRecoveryReview !== 'function' || typeof services.recover !== 'function') return false;
      state.confirmed = false; state.error = null;
      try {
        const value = await saved(); if (!adopt(value) || value.state !== 'draft' || !value.documentId) return false;
        const raw = await services.checkAttempt({packageId, packageFingerprint: value.packageFingerprint}); if (!current()) return false;
        const checked = project(raw);
        if (checked.packageFingerprint !== value.packageFingerprint || checked.documentId !== value.documentId || checked.providerRequestCreated
            || checked.testMode !== null || checked.statusSource !== 'provider') throw Error('The existing request could not be verified.');
        if (!adopt(checked) || checked.state !== 'draft') return false;
        const selected = checked.recoverySelection || (review ? {agreementIds: review.agreementIds, disclosureIds: review.disclosureIds} : null);
        if (!selected) throw Error('The original source selection is unavailable.');
        const accepted = await onReview({packageId, expectedVersion: checked.package.version,
          agreementIds: [...selected.agreementIds], disclosureIds: [...selected.disclosureIds],
          expectedDocumentId: checked.documentId, expectedRequestFingerprint: checked.packageFingerprint});
        return current() && accepted !== false;
      } catch {if (current()) state.error = 'The saved PDFs could not be opened. Check this request’s status before trying again.'; return false;}
    });},
    checkStatus() {return run(async () => {
      state.confirmed = false; state.error = null;
      try {
        const value = await saved(); if (!adopt(value)) return false;
        if (value.state === 'no_saved_attempt') return true;
        const raw = await services.checkAttempt({packageId, packageFingerprint: value.packageFingerprint});
        if (!current()) return false;
        const checked = project(raw);
        if (checked.packageFingerprint !== value.packageFingerprint || checked.providerRequestCreated || checked.testMode !== null
            || value.documentId && checked.documentId !== value.documentId
            || checked.statusSource !== (['creation_unconfirmed', 'no_saved_attempt'].includes(checked.state) ? 'saved' : 'provider')) throw Error('Status unconfirmed.');
        return adopt(checked);
      } catch {if (current()) state = {phase: 'uncertain', confirmed: false, error: 'The saved status could not be confirmed. Your attempt is kept. Check again before sending.'}; return false;}
    });},
    openCompleted(action = 'preview') {return run(async () => {
      if (state.phase !== 'signed' || !['preview', 'print', 'share'].includes(action) || typeof services.loadCompletedPdf !== 'function' || typeof services.preview !== 'function') return false;
      let bytes; state.error = null; state.outputMessage = null;
      try {
        const value = await saved(); if (!adopt(value) || value.state !== 'signed') return false;
        bytes = await services.loadCompletedPdf(clone(value)); if (!current()) return false;
        if (!(bytes instanceof Uint8Array) || ![37, 80, 68, 70, 45].every((value, index) => bytes[index] === value)) throw Error('Signed PDF unavailable.');
        const latest = await saved();
        if (latest.state !== 'signed' || latest.documentId !== value.documentId || latest.packageFingerprint !== value.packageFingerprint
            || JSON.stringify(latest.package) !== JSON.stringify(value.package)) throw Error('The signed package changed.');
        const result = await services.preview({bytes, action, isCurrent: current}); if (!current()) return false;
        if (action === 'preview' ? result?.opened !== true : result?.dialogOpened !== true) throw Error('Output unconfirmed.');
        state.outputMessage = action === 'print' ? 'Check your device or printer to confirm printing. The original signed PDF was used.'
          : action === 'share' ? 'Sharing options opened for the original signed PDF. Confirm any save or delivery in the app you choose.' : null;
        return true;
      } catch {if (current()) state.error = 'The signed package PDF could not be opened. Check status and try again.'; return false;}
      finally {bytes?.fill?.(0);}
    });},
    complete(onComplete) {return run(async () => {
      if (completed || !attempt || !['sent', 'signed', 'void'].includes(state.phase) || typeof onComplete !== 'function') return false;
      try {await onComplete(clone(attempt)); if (!current()) return false; completed = true; return true;}
      catch {if (current()) state.error = 'The request is saved. Close this screen and reopen the package to continue.'; return false;}
    });},
    dispose() {if (disposal) return disposal; active = false; listeners.clear(); review = null; viewedDocuments = []; attempt = null;
      state = {phase: 'closed', confirmed: false, error: null};
      disposal = Promise.resolve().then(() => services.clearPreview?.()); return disposal;}
  });
}
