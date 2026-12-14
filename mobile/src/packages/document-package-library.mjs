import {documentPackageSelectionMessage} from '../api/custom-document-packages.mjs';
import {packageNoticeTransaction} from './package-form-runtime.mjs';

export const PACKAGE_TRANSACTION_LABELS = Object.freeze({buyer: 'Buyer', seller: 'Seller', tenant: 'Tenant', landlord: 'Landlord'});
const clone = value => JSON.parse(JSON.stringify(value));

export function packageDocumentChoice(document, transaction, catalog) {
  if (!document.transactions.includes(transaction)) return {enabled: false, note: `For ${document.transactions.join(' / ')} transactions.`};
  if (document.availability === 'public_reference' || document.packageMode === 'reference_only') return {enabled: false, note: 'Reference only — not included for signatures.'};
  if (document.code === 'IABS' && document.availability === 'agent_profile' && document.packageMode === 'informational_appendix') {
    const status = catalog.profileDocuments.IABS.status;
    return {enabled: status === 'available', note: status === 'available' ? 'Your saved IABS — information only.' : status === 'needs_setup' ? 'Add your IABS in Profile first.' : 'IABS status unavailable. Refresh the library.'};
  }
  if (document.availability !== 'ready' || !['exclusive_choice', 'reviewed_disclosure', 'separate_workflow'].includes(document.packageMode)) return {enabled: false, note: 'Not available for preparation yet.'};
  const noticeTransaction=packageNoticeTransaction(document.code);
  if(noticeTransaction&&noticeTransaction!==transaction)return {enabled:false,note:`Prepare this notice in a ${PACKAGE_TRANSACTION_LABELS[noticeTransaction]} package.`};
  return {enabled: true, note: document.packageMode === 'separate_workflow' ? 'Prepared through its existing document workflow.' : 'Available for this transaction.'};
}

export function createDocumentPackageLibrary({loadCatalog, validateSelection, isCurrent = () => true, initialSelection = null}) {
  if (initialSelection && (!Object.hasOwn(PACKAGE_TRANSACTION_LABELS, initialSelection.transaction) || !Array.isArray(initialSelection.documents) || initialSelection.documents.length > 20 || new Set(initialSelection.documents).size !== initialSelection.documents.length || initialSelection.documents.some(code => typeof code !== 'string'))) throw TypeError('A saved selection is required.');
  let active = true, generation = 0;
  let state = {phase: 'idle', catalog: null, transaction: initialSelection?.transaction || 'buyer', query: '', selectedCodes: [...(initialSelection?.documents || [])], selection: null, busy: false, continued: false, error: ''};
  const listeners = new Set();
  const current = () => active && isCurrent();
  const inactive = () => ({phase: 'inactive', catalog: null, transaction: 'buyer', query: '', selectedCodes: [], selection: null, busy: false, continued: false, error: ''});
  const snapshot = () => clone(current() ? state : inactive());
  const publish = changes => {if (!current()) return; state = {...state, ...changes}; for (const callback of listeners) callback(snapshot());};
  const editable = () => current() && !state.busy;
  const invalidate = changes => {generation++; publish({...changes, phase: state.catalog ? 'choosing' : state.phase, selection: null, continued: false, error: ''});};
  const choices = () => state.catalog?.documents || [];
  const missing = () => state.selectedCodes.filter(code => {
    const item = choices().find(row => row.code === code);
    return !item || !packageDocumentChoice(item, state.transaction, state.catalog).enabled;
  });
  return {
    isCurrent: current, getSnapshot: snapshot,
    subscribe(callback) {if (!current()) return () => {}; listeners.add(callback); return () => listeners.delete(callback);},
    async load() {
      if (!editable()) return false;
      const token = ++generation; publish({busy: true, error: '', selection: null, continued: false, phase: 'loading'});
      try {
        const catalog = await loadCatalog();
        if (!current() || token !== generation) return false;
        // Refresh retains every selection. Removed/disabled selections stay
        // visible in the selected list until the agent explicitly removes them.
        publish({catalog: clone(catalog), phase: 'choosing', busy: false}); return true;
      } catch (_) {
        if (current() && token === generation) publish({busy: false, phase: 'unavailable', error: 'The document library could not be loaded. Your selection is unchanged. Try again.'});
        return false;
      }
    },
    setTransaction(transaction) {
      if (!editable() || !Object.hasOwn(PACKAGE_TRANSACTION_LABELS, transaction) || transaction === state.transaction) return false;
      invalidate({transaction, selectedCodes: []}); return true;
    },
    setQuery(query) {if (!editable() || typeof query !== 'string') return false; publish({query: query.slice(0, 180)}); return true;},
    toggle(code) {
      if (!editable()) return false;
      if (state.selectedCodes.includes(code)) {invalidate({selectedCodes: state.selectedCodes.filter(value => value !== code)}); return true;}
      const item = choices().find(row => row.code === code);
      if (!item || !packageDocumentChoice(item, state.transaction, state.catalog).enabled || state.selectedCodes.length >= 20) return false;
      invalidate({selectedCodes: [...state.selectedCodes, code]}); return true;
    },
    edit() {if (!editable()) return false; invalidate({}); return true;},
    async review() {
      if (!editable() || !state.catalog || !state.selectedCodes.length) return false;
      if (missing().length) {publish({error: 'Remove the unavailable documents from your selection before continuing.'}); return false;}
      const token = ++generation, input = {transaction: state.transaction, documents: [...state.selectedCodes]};
      publish({busy: true, selection: null, error: ''});
      try {
        const selection = await validateSelection(input);
        if (!current() || token !== generation) return false;
        if (selection.transaction !== input.transaction || JSON.stringify(selection.documents) !== JSON.stringify(input.documents) || typeof selection.combinedSigningAvailable !== 'boolean' || selection.preparationMode !== 'existing_workflows') throw Error('Selection mismatch');
        publish({selection: clone(selection), phase: 'review', busy: false}); return true;
      } catch (failure) {
        if (current() && token === generation) publish({busy: false, phase: 'choosing', error: failure?.code === 'package_selection_invalid' ? documentPackageSelectionMessage(failure.message) : 'The selection could not be checked. Nothing was saved or sent. Try again.'});
        return false;
      }
    },
    async continue(onContinue) {
      if (!editable() || state.continued || state.phase !== 'review' || !state.selection || typeof onContinue !== 'function') return false;
      const token = ++generation, selection = clone(state.selection); publish({busy: true, error: ''});
      try {const accepted = await onContinue(selection); if (accepted === false) throw Error('Next step unavailable.'); if (!current() || token !== generation) return false; publish({continued: true}); return true;}
      catch (_) {if (current() && token === generation) publish({error: 'The next step could not be opened. Your selection is unchanged.'}); return false;}
      finally {if (current() && token === generation) publish({busy: false});}
    },
    dispose() {active = false; generation++; listeners.clear(); state = inactive();},
  };
}
