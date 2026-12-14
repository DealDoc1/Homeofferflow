export function createPackageHub({React, View, Text, Pressable, colors, bindings}) {
  const h = React.createElement, {useState, useRef, useEffect} = React;
  return function PackageHub({flow, onClose}) {
    const ref = useRef(null); if (ref.current?.flow !== flow) ref.current = {flow, active: true};
    const token = ref.current, current = () => ref.current === token && token.active && flow.isCurrent();
    const [snapshot, setSnapshot] = useState(() => ({flow, state: flow.getSnapshot()}));
    const state = snapshot.flow === flow ? snapshot.state : flow.getSnapshot();
    useEffect(() => {token.active = true; const off = flow.subscribe(value => {if (current()) setSnapshot({flow, state: value});});
      return () => {token.active = false; off(); Promise.resolve().then(() => {if (!token.active) flow.dispose();});};}, [flow]);
    if (!current()) return null;
    const model = state.model, safe = fn => (...args) => current() && state.model === flow.getSnapshot().model && typeof fn === 'function' ? fn(...args) : false;
    let child;
    if (state.route === 'history') child = h(bindings.HistoryScreen, {model, onBack: safe(onClose), onCreate: safe(() => flow.startLibrary(model)), onOpen: safe(result => flow.openSaved(result, model))});
    else if (state.route === 'library') child = h(bindings.LibraryScreen, {library: model, onBack: safe(() => flow.history(model)), onContinue: safe(selection => flow.choose(selection, model))});
    else if (state.route === 'details') child = h(bindings.DetailsScreen, {model, onBack: safe(() => flow.backDetails(model)), onContinue: safe(saved => flow.continueDetails(saved, model))});
    else if (state.route === 'preparation') child = h(bindings.Workspace, {model, userId: state.userId, formRuntime: state.formRuntime,
      onPackageVisible: safe(saved => flow.confirmVisible(saved, model)), onBack: safe(() => flow.history(model)), onDelivered: safe(() => flow.history(model))});
    else if (state.route === 'delivery') child = h(bindings.DeliveryScreen, {model, onClose: safe(() => flow.history(model)), onComplete: safe(() => flow.history(model)),
      onPackageVisible: safe(saved => flow.confirmVisible(saved, model)), onReviewSaved: safe(input => flow.reviewSaved(input, model)), onBack: state.reviewInput ? safe(() => flow.backDelivery(model)) : undefined});
    else if (state.route === 'review') child = h(bindings.DocumentReviewScreen, {model, onBack: safe(() => flow.backReview(model)), onContinue: safe(receipt => flow.confirm(receipt, model))});
    else return null;
    return h(View, {style: {flex: 1}}, state.recoveryNotice ? h(View, {style: {backgroundColor: colors.paper, padding: 12, gap: 8}},
      h(Text, {style: {color: colors.ink}, accessibilityLiveRegion: 'polite'}, state.recoveryNotice),
      h(Pressable, {accessibilityRole: 'button', accessibilityLabel: 'Check saved package', disabled: !state.canRetryRecovery,
        accessibilityState: {disabled: !state.canRetryRecovery, busy: state.recoveryBusy}, style: {backgroundColor: colors.accent, padding: 12, minHeight: 48, borderRadius: 8},
        onPress: safe(() => flow.retryRecovery(model))}, h(Text, {style: {color: colors.accentText, textAlign: 'center', fontWeight: '700'}}, 'Check saved package'))) : null,
      state.error ? h(Text, {style: {color: colors.ink, backgroundColor: colors.paper, padding: 16}, accessibilityLiveRegion: 'polite'}, state.error) : null, child);
  };
}
