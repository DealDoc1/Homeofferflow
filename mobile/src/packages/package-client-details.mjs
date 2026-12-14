import {captureNativePackageDetails, documentPackageClientMessage, projectNativePackageDraft, projectValidatedPackageDetails} from '../api/custom-document-packages.mjs';
import {validatedGoogleAddressParts} from '../representation/native-client-address.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) && value !== '00000000-0000-0000-0000-000000000000';
const editableDetails = (selection, info) => captureNativePackageDetails({transaction: selection.transaction, documents: selection.documents,
  clientInfo: {parties: info.parties.map(({name, email}) => ({name, email})), propertyAddress: info.propertyAddress || ''}});

export function createPackageClientDetails({userId, selection, session}) {
  if (!uuid(userId) || ['isCurrent', 'recover', 'save', 'update', 'acknowledge', 'validateDetails', 'loadSaved', 'dispose'].some(name => typeof session?.[name] !== 'function')) throw TypeError('Owned package details adapters are required.');
  userId = userId.toLowerCase();
  let active = true, generation = 0;
  const listeners = new Set(), current = () => active && session.isCurrent();
  const initial = editableDetails(selection, {parties: [{name: '', email: ''}]});
  let state = {phase: 'idle', busy: false, details: initial, validated: null, package: null, requestId: null,
    recovered: false, addressSelecting: false, continued: false, needsRefresh: false, error: '', message: ''};
  const snapshot = () => current() ? clone(state) : {phase: 'inactive', busy: false, details: null, validated: null, package: null, requestId: null, error: '', message: ''};
  const publish = changes => {if (!current()) return; state = {...state, ...changes}; for (const callback of listeners) callback(snapshot());};
  const editing = () => current() && !state.busy && state.phase === 'editing';
  const canEditSaved = () => current() && !state.busy && state.phase === 'saved' && !state.continued && !state.needsRefresh
    && state.package?.status === 'draft' && !state.package.sent && !state.package.deliveryTracked && !state.package.deliveryReserved;
  const useSaved = (row, requestId, recovered) => {
    if (!uuid(requestId)) throw Error('Missing request association');
    const saved = projectNativePackageDraft(row, {userId, requestId});
    publish({package: saved, requestId, recovered, details: editableDetails(saved, saved.clientInfo),
      validated: null, continued: false, needsRefresh: false, busy: false, addressSelecting: false, phase: 'saved', error: '',
      message: recovered ? 'An earlier package was recovered. Review its saved client details before continuing.' : 'The client details are saved. No documents were sent for signature.'});
  };
  return {
    isCurrent: current, getSnapshot: snapshot,
    subscribe(callback) {if (!current()) return () => {}; listeners.add(callback); return () => listeners.delete(callback);},
    async load() {
      if (!current() || state.busy) return false;
      const token = ++generation, existing = state.package; publish({phase: 'checking', busy: true, error: '', validated: null, continued: false, addressSelecting: false});
      try {
        if (existing) {
          const saved = await session.loadSaved(existing.id);
          if (!current() || token !== generation) return false;
          if (!saved || saved.id !== existing.id) throw Error('Saved package unavailable');
          useSaved(saved, state.requestId, true); return true;
        }
        const result = await session.recover();
        if (!current() || token !== generation) return false;
        if (result?.kind === 'saved_package') useSaved(result.package, result.requestId, true);
        else if (result?.kind === 'none') publish({phase: 'editing', busy: false, requestId: null, error: '', message: ''});
        else if (result?.kind === 'not_found' && uuid(result.requestId)) publish({phase: 'editing', busy: false, requestId: result.requestId,
          error: '', message: 'No saved package was found for this reference. Review the details and retry with the same reference.'});
        else throw Error('Unknown recovery result');
        return true;
      } catch (_) {
        if (current() && token === generation) publish({phase: 'blocked', busy: false, error: 'The saved package could not be checked. Check again before starting another.'});
        return false;
      }
    },
    changeClient(index, field, value) {
      if (!editing() || !Number.isInteger(index) || !state.details.clientInfo.parties[index] || !['name', 'email'].includes(field) || typeof value !== 'string' || value.length > 2048) return false;
      const details = clone(state.details); details.clientInfo.parties[index][field] = value;
      generation++; publish({details, validated: null, error: '', message: ''}); return true;
    },
    setClientCount(count) {
      if (!editing() || ![1, 2].includes(count)) return false;
      const details = clone(state.details);
      if (count === 1) details.clientInfo.parties = details.clientInfo.parties.slice(0, 1);
      else if (details.clientInfo.parties.length === 1) details.clientInfo.parties.push({name: '', email: ''});
      generation++; publish({details, validated: null, error: ''}); return true;
    },
    changeAddress(value) {
      if (!editing() || typeof value !== 'string' || value.length > 2048) return false;
      const details = clone(state.details); details.clientInfo.propertyAddress = value;
      generation++; publish({details, validated: null, error: '', message: ''}); return true;
    },
    addressSelecting(value) {if (!editing() || typeof value !== 'boolean') return false; publish({addressSelecting: value}); return true;},
    chooseAddress(selection) {
      if (!editing()) return false;
      try {
        validatedGoogleAddressParts(selection);
        if ([...selection.formattedAddress].length > 400 || /[\u0000-\u001f]/.test(selection.formattedAddress)) throw Error('Invalid address');
        const details = clone(state.details); details.clientInfo.propertyAddress = selection.formattedAddress;
        generation++; publish({details, addressSelecting: false, validated: null, error: ''}); return true;
      } catch (_) {publish({addressSelecting: false, error: 'Review the complete property address. It was not changed.'}); return false;}
    },
    async review() {
      if (!editing() || state.addressSelecting) return false;
      const token = ++generation, input = clone(state.details); publish({busy: true, error: '', message: ''});
      try {
        const result = await session.validateDetails(input);
        if (!current() || token !== generation) return false;
        const validated = projectValidatedPackageDetails(result, input);
        publish({phase: 'review', busy: false, validated, details: editableDetails(validated.selection, validated.clientInfo)}); return true;
      } catch (failure) {
        if (current() && token === generation) publish({busy: false, error: failure?.code === 'package_details_invalid' ? documentPackageClientMessage(failure.message) : 'The client details could not be checked. Nothing was saved or sent. Try again.'});
        return false;
      }
    },
    edit() {if (!current() || state.busy || state.phase !== 'review') return false; generation++; publish({phase: 'editing', validated: null, error: ''}); return true;},
    canEditSaved,
    editSaved() {
      if (!canEditSaved()) return false;
      generation++; publish({phase: 'editing', validated: null, continued: false, error: '', message: 'Changes apply to this saved draft. Review them before saving.'}); return true;
    },
    async save() {
      if (!current() || state.busy || state.phase !== 'review' || !state.validated) return false;
      const token = ++generation, details = clone(state.details); publish({phase: 'saving', busy: true, error: ''});
      try {
        const original = state.package;
        const result = original ? {kind: 'saved_package', package: await session.update({packageId: original.id, expectedVersion: original.version, clientInfo: details.clientInfo}), requestId: state.requestId}
          : await session.save(details);
        if (!current() || token !== generation) return false;
        if (result?.kind !== 'saved_package') throw Error('Unconfirmed package');
        useSaved(result.package, result.requestId, result.recovered === true); return true;
      } catch (_) {
        if (current() && token === generation) publish({phase: 'blocked', busy: false, error: state.package ? 'The change could not be confirmed. Refresh this saved package before editing again.' : 'The package save could not be confirmed. Check the saved package before trying to save again.'});
        return false;
      }
    },
    async continue(onContinue) {
      if (!current() || state.busy || state.phase !== 'saved' || !state.package || state.continued || state.needsRefresh || typeof onContinue !== 'function') return false;
      const token = ++generation, saved = clone(state.package), requestId = state.requestId; publish({busy: true, error: ''});
      try {
        await session.acknowledge({requestId, packageId: saved.id, expectedVersion: saved.version});
        if (!current() || token !== generation) return false;
        const accepted = await onContinue(saved); if (accepted === false) throw Error('Next step unavailable.');
        if (!current() || token !== generation) return false;
        publish({continued: true}); return true;
      } catch (_) {
        if (current() && token === generation) publish({needsRefresh: true, error: 'The saved package changed or the next step could not open. Refresh it before continuing.'});
        return false;
      } finally {if (current() && token === generation) publish({busy: false});}
    },
    hasUnsavedDetails() {
      if (!current()) return false;
      if (state.package) return ['editing', 'review', 'blocked'].includes(state.phase)
        && JSON.stringify(state.details) !== JSON.stringify(editableDetails(state.package, state.package.clientInfo));
      return state.details.clientInfo.parties.some(party => party.name || party.email) || Boolean(state.details.clientInfo.propertyAddress);
    },
    addressLookup() {return current() ? session.createAddressLookup?.() : undefined;},
    dispose() {active = false; generation++; listeners.clear(); session.dispose(); state = {phase: 'inactive', details: null, package: null};},
  };
}
