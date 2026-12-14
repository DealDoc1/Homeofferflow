import {projectNativePackageDraft} from '../api/custom-document-packages.mjs';
// Account-bound navigation only. Child models own source, save and signing rules.
export function createPackageFlow({userId, isCurrent, bindings, formRuntime, isVisible = () => true}) {
  if (typeof isVisible !== 'function' || typeof isCurrent !== 'function' || !formRuntime?.supports || !formRuntime?.open
      || ['createHistory', 'createLibrary', 'createDetails', 'createPreparation', 'createDelivery', 'createRecoveryDocumentReview'].some(key => typeof bindings?.[key] !== 'function')) throw TypeError('Complete native package navigation is required.');
  const copy = value => value == null ? value : JSON.parse(JSON.stringify(value));
  let active = true, state = {route: 'idle', model: null, selection: null, reviewInput: null, error: null};
  let visibility = null;
  const listeners = new Set(), current = () => active && isCurrent(), context = () => ({userId, isCurrent: current});
  const snapshot = () => current() ? {...state, selection: copy(state.selection), reviewInput: copy(state.reviewInput), userId, formRuntime, recoveryNotice: visibility?.failed ? 'This package is saved. Its recovery check did not finish. Retry the check or continue with this package.' : null, recoveryBusy: visibility?.busy === true, canRetryRecovery: visibility?.failed === true && !visibility.busy} : {route: 'inactive', model: null, error: null};
  const emit = () => {if (current()) for (const fn of listeners) try {fn(snapshot());} catch { /* Navigation observers cannot mutate saved work. */ }};
  const drop = model => {try {void Promise.resolve(model?.dispose()).catch(() => {});} catch { /* The account guard still invalidates late work. */ }};
  const source = (model, routes) => current() && state.model === model && routes.includes(state.route);
  const replace = (route, build, extra = {}) => {
    if (!current()) return false;
    let model;
    try {model = build(); if (!current()) {drop(model); return false;}}
    catch {state.error = 'This step could not open. Your saved work is kept. Try again.'; emit(); return false;}
    const previous = state.model; visibility = null; state = {route, model, selection: state.selection, reviewInput: null, error: null, ...extra};
    drop(previous); emit(); return true;
  };
  const history = model => source(model, ['library', 'details', 'preparation', 'delivery', 'review'])
    && replace('history', () => bindings.createHistory(context()), {selection: null});
  const acknowledgeViewed = typeof formRuntime.acknowledgeViewed === 'function'
    ? input => formRuntime.acknowledgeViewed({...input, userId, isCurrent: () => current() && input.isCurrent()}) : undefined;
  const review = input => replace('review', () => bindings.createRecoveryDocumentReview({...context(), input, acknowledgeViewed}), {reviewInput: copy(input)});
  const openPackage = (saved, model, routes) => {
    if (!source(model, routes)) return false;
    const owned = projectNativePackageDraft(saved, {userId, packageId: saved?.id});
    const tracked = owned.sent || owned.deliveryTracked || owned.deliveryReserved || ['sent', 'signed', 'void'].includes(owned.status);
    return tracked ? replace('delivery', () => bindings.createDelivery({...context(), packageId: owned.id}))
      : replace('preparation', () => bindings.createPreparation({...context(), package: owned}));
  };
  const visiblePackage = model => {
    const value = model.getSnapshot(); return value.attempt?.package || value.package;
  };
  const confirmVisible = async (saved, model, retry = false) => {
    if (!source(model, ['preparation', 'delivery']) || !isVisible() || typeof bindings.acknowledgeVisiblePackage !== 'function') return false;
    let captured; try {captured = projectNativePackageDraft(saved, {userId, packageId: saved?.id});} catch {return false;}
    if (JSON.stringify(visiblePackage(model)) !== JSON.stringify(captured)) return false;
    const key = JSON.stringify(captured);
    if (visibility?.model === model && visibility.key === key && (visibility.busy || !retry)) return false;
    const token = {model, key, package: captured, busy: true, failed: false}; visibility = token; emit();
    const guard = () => source(model, ['preparation', 'delivery']) && visibility === token && isVisible()
      && JSON.stringify(visiblePackage(model)) === key;
    try {
      const result = await bindings.acknowledgeVisiblePackage({userId, isCurrent: guard, package: captured});
      if (!guard()) return false;
      if (typeof result?.acknowledged !== 'boolean' || result.acknowledged && result.id !== captured.id) throw Error('Unconfirmed recovery check.');
      return true;
    } catch {if (source(model, ['preparation', 'delivery']) && visibility === token) token.failed = true; return false;}
    finally {token.busy = false; if (source(model, ['preparation', 'delivery']) && visibility === token) emit();}
  };
  if (!replace('history', () => bindings.createHistory(context()))) throw Error('Saved packages could not open.');
  return Object.freeze({isCurrent: current, getSnapshot: snapshot,
    subscribe(fn) {listeners.add(fn); return () => listeners.delete(fn);},
    startLibrary(model) {return source(model, ['history']) && !model.getSnapshot().busy && replace('library', () => bindings.createLibrary(context()));},
    choose(selection, model) {
      if (!source(model, ['library'])) return false;
      return replace('details', () => bindings.createDetails({...context(), selection}), {selection: copy(selection)});
    },
    openSaved(result, model) {return openPackage(result?.package, model, ['history']);},
    continueDetails(saved, model) {return openPackage(saved, model, ['details']);},
    backDetails(model) {
      if (!source(model, ['details'])) return false;
      return model.getSnapshot().package ? history(model)
        : replace('library', () => bindings.createLibrary({...context(), initialSelection: state.selection}));
    },
    history,
    confirmVisible,
    retryRecovery(model) {return visibility?.model === model && visibility.failed && !visibility.busy ? confirmVisible(visibility.package, model, true) : false;},
    reviewSaved(input, model) {return source(model, ['delivery']) && review(input);},
    confirm(receipt, model) {
      if (!source(model, ['review'])) return false;
      return replace('delivery', () => bindings.createDelivery({...context(), packageId: receipt?.review?.packageId, receipt}), {reviewInput: state.reviewInput});
    },
    backDelivery(model) {return source(model, ['delivery']) && state.reviewInput && model.getSnapshot().canReview && review(state.reviewInput);},
    backReview(model) {return source(model, ['review']) && replace('delivery', () => bindings.createDelivery({...context(), packageId: state.reviewInput.packageId}));},
    dispose() {if (!active) return; active = false; visibility = null; drop(state.model); listeners.clear(); state = {route: 'inactive', model: null, error: null};}
  });
}
