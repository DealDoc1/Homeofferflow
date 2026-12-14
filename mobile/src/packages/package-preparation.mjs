import {projectNativePackageDraft} from '../api/custom-document-packages.mjs';
const clone = value => JSON.parse(JSON.stringify(value));
export const preparedSourceKey = row => row.sourceKind + ':' + row.id;
export function createPackagePreparation({userId, package: initial, session}) {
  const saved = projectNativePackageDraft(initial, {userId, packageId: initial?.id});
  if (['isCurrent', 'loadSaved', 'loadPreparation', 'validatePreparation', 'dispose'].some(name => typeof session?.[name] !== 'function')) throw TypeError('Owned package preparation adapters are required.');
  let active = true, generation = 0;
  const current = () => active && session.isCurrent(), listeners = new Set();
  let state = {phase: 'idle', busy: false, package: saved, documents: [], candidates: [], selected: [], canPrepare: false, selectionValid: false, validated: null, error: '', message: '', continued: false};
  const snapshot = () => current() ? clone(state) : {phase: 'inactive', busy: false, package: null, documents: [], candidates: [], selected: [], validated: null, error: '', message: ''};
  const publish = changes => {if (!current()) return; state = {...state, ...changes}; for (const callback of listeners) callback(snapshot());};
  return {isCurrent: current, getSnapshot: snapshot,
    subscribe(callback) {listeners.add(callback); return () => listeners.delete(callback);},
    async load() {
      if (!current() || state.busy) return false;
      const token = ++generation; publish({phase: 'loading', busy: true, validated: null, continued: false, error: '', canPrepare: false});
      try {
        const row = await session.loadSaved(state.package.id);
        if (!current() || token !== generation) return false;
        const saved = projectNativePackageDraft(row, {userId, packageId: state.package.id});
        const result = await session.loadPreparation({packageId: saved.id, expectedVersion: saved.version});
        if (!current() || token !== generation) return false;
        if (result?.package?.id !== saved.id || result.package.version !== saved.version) throw Error('Package changed');
        const selected = state.selected.filter(key => result.candidates.some(row => preparedSourceKey(row) === key && row.signingAvailability !== 'other_request'
          && state.candidates.some(old => preparedSourceKey(old) === key && old.updatedAt === row.updatedAt)));
        publish({...result, selected, phase: 'ready', busy: false, message: selected.length < state.selected.length ? 'A selected form changed or is no longer available. Review your saved-form choices.' : ''}); return true;
      } catch (_) {
        if (current() && token === generation) publish({phase: 'error', busy: false, documents: [], candidates: [], selected: [],
          error: 'The package documents could not be confirmed. Refresh this saved package. Nothing was sent.'}); return false;
      }
    },
    toggle(key) {
      if (!current() || state.busy || state.phase !== 'ready' || !state.canPrepare) return false;
      const row = state.candidates.find(row => preparedSourceKey(row) === key);
      if (!row || row.signingAvailability === 'other_request') return false;
      generation++; publish({selected: state.selected.includes(key) ? state.selected.filter(value => value !== key) : [...state.selected, key], validated: null, error: '', message: ''}); return true;
    },
    async review() {
      if (!current() || state.busy || state.phase !== 'ready' || !state.canPrepare || !state.selected.length) return false;
      const rows = state.selected.map(key => state.candidates.find(row => preparedSourceKey(row) === key));
      const input = {packageId: state.package.id, expectedVersion: state.package.version,
        agreementIds: rows.filter(row => row.sourceKind === 'agreement').map(row => row.id), disclosureIds: rows.filter(row => row.sourceKind === 'seller_disclosure').map(row => row.id)};
      const token = ++generation; publish({busy: true, error: '', validated: null});
      try {
        const validated = await session.validatePreparation(input);
        if (!current() || token !== generation) return false;
        if (validated?.compatible !== true || validated.sent !== false || validated.packageId !== input.packageId || validated.expectedVersion !== input.expectedVersion
            || JSON.stringify(validated.agreementIds) !== JSON.stringify(input.agreementIds) || JSON.stringify(validated.disclosureIds) !== JSON.stringify(input.disclosureIds)) throw Error('Selection changed');
        publish({phase: 'review', busy: false, validated, continued: false}); return true;
      } catch (failure) {
        if (current() && token === generation) publish({busy: false, phase: failure?.code === 'package_preparation_invalid' ? 'ready' : 'error', error: failure?.code === 'package_preparation_invalid'
          ? 'Choose saved forms for every selected document and the same clients, without duplicates.' : 'The selected forms could not be confirmed. Refresh before reviewing again.'}); return false;
      }
    },
    edit() {if (!current() || state.busy || state.phase !== 'review') return false; generation++; publish({phase: 'ready', validated: null, error: '', continued: false}); return true;},
    async continue(onContinue) {
      if (!current() || state.busy || state.phase !== 'review' || !state.validated || state.continued || typeof onContinue !== 'function') return false;
      const token = ++generation; publish({busy: true, error: ''});
      try {await onContinue({package: clone(state.package), selection: clone(state.validated)});
        if (!current() || token !== generation) return false; publish({continued: true}); return true;
      } catch (_) {if (current() && token === generation) publish({phase: 'error', canPrepare: false, validated: null, error: 'The document review could not open. Refresh the saved package before continuing.'}); return false;}
      finally {if (current() && token === generation) publish({busy: false});}
    },
    async prepare(code, onPrepare) {
      if (!current() || state.busy || state.phase !== 'ready' || !state.canPrepare || code === 'IABS' || !state.documents.some(row => row.code === code) || typeof onPrepare !== 'function') return false;
      const token = ++generation; publish({busy: true, error: '', validated: null});
      try {await onPrepare({package: clone(state.package), documentCode: code}); if (!current() || token !== generation) return false; return true;}
      catch (_) {if (current() && token === generation) publish({error: 'This form could not open. Your saved package is kept. Try again.'}); return false;}
      finally {if (current() && token === generation) publish({busy: false});}
    },
    dispose() {active = false; generation++; listeners.clear(); session.dispose(); state = {package: null};},
  };
}
