const messages = {
  loading: 'Checking the saved package and current signing details…', sending: 'Sending one package and confirming its saved delivery status…',
  confirm: 'Every package PDF has been opened. Confirm the documents and signer email addresses before sending.',
  confirm_recovery: 'Every saved-request PDF has been opened again. Confirm the documents and signers to send this existing request.',
  unavailable: 'Signature sending is currently unavailable. Your package remains saved.',
  needs_review: 'Open and review the package documents before requesting signatures.',
  creation_unconfirmed: 'Delivery of this saved signing attempt is unconfirmed. Check its status. If it remains unconfirmed, contact support from your dashboard.',
  draft: 'This signing request is saved as an unsent draft. Checking status does not send invitations. Review the existing request before sending it again.',
  uncertain: 'Delivery is unconfirmed. Check the existing saved attempt before taking another signing action.',
  changed: 'This package changed. Close it and reopen its current documents.',
  sent: 'The signature request is saved as sent. All signer invitations use the same package.',
  signed: 'This package is fully signed.', void: 'This signing request has ended.'
};

export function createPackageDeliveryScreen({React, SafeAreaView, ScrollView, View, Text, Pressable, ActivityIndicator, BackHandler, colors}) {
  const h = React.createElement, {useState, useEffect, useRef} = React;
  const styles = {screen: {flex: 1, backgroundColor: colors.paper}, content: {padding: 20, gap: 14},
    title: {color: colors.ink, fontSize: 25, fontWeight: '700'}, text: {color: colors.ink, fontSize: 16, lineHeight: 23},
    muted: {color: colors.muted, fontSize: 14, lineHeight: 21}, card: {backgroundColor: colors.card, padding: 14, gap: 8, borderRadius: 10},
    button: {backgroundColor: colors.accent, borderRadius: 10, padding: 13, minHeight: 48},
    buttonText: {color: colors.accentText, fontSize: 16, fontWeight: '700', textAlign: 'center'}};
  return function PackageDeliveryScreen({model, onBack, onClose, onComplete, onReviewSaved, onPackageVisible}) {
    const ref = useRef(null); if (ref.current?.model !== model) ref.current = {model, active: true};
    const token = ref.current, current = () => token.active && ref.current === token && model.isCurrent();
    const [snapshot, setSnapshot] = useState(() => ({model, state: model.getSnapshot()}));
    const state = snapshot.model === model ? snapshot.state : model.getSnapshot();
    useEffect(() => {token.active = true; const off = model.subscribe(value => {if (current()) setSnapshot({model, state: value});});
      void model.load(); return () => {token.active = false; off(); Promise.resolve().then(() => {if (!token.active) void Promise.resolve(model.dispose()).catch(() => {});});};}, [model]);
    const close = () => {if (current() && !model.getSnapshot().busy) onClose?.();};
    const back = () => {if (!current() || model.getSnapshot().busy) return; if (model.getSnapshot().canReview && onBack) onBack(); else close();};
    useEffect(() => {const listener = BackHandler?.addEventListener('hardwareBackPress', () => {back(); return true;}); return () => listener?.remove();}, [model, onBack, onClose]);
    if (!current()) return null;
    const button = (label, action, disabled = false) => h(Pressable, {accessibilityRole: 'button', accessibilityLabel: label,
      accessibilityState: {disabled, busy: state.busy}, disabled, style: {...styles.button, opacity: disabled ? 0.5 : 1},
      onPress: () => {if (current() && !model.getSnapshot().busy && !disabled) return action();}}, h(Text, {style: styles.buttonText}, label));
    const confirming = ['confirm', 'confirm_recovery'].includes(state.phase), terminal = ['sent', 'signed', 'void'].includes(state.phase);
    const clients = state.attempt?.package?.clientInfo?.parties || state.review?.package.clientInfo.parties || [];
    return h(SafeAreaView, {style: styles.screen}, h(ScrollView, {style: {flex: 1}, contentContainerStyle: styles.content},
      h(Text, {accessibilityRole: 'header', style: styles.title}, confirming ? state.recovery ? 'Confirm saved signature request' : 'Confirm package signatures' : 'Package signing status'),
      h(Text, {key: state.attempt?.package ? state.attempt.package.id + ':' + state.attempt.package.version + ':' + state.attempt.package.updatedAt : 'loading',
        onLayout: () => {if (current() && state.attempt?.package && model.getSnapshot().attempt?.package.version === state.attempt.package.version) void onPackageVisible?.(state.attempt.package);},
        selectable: true, style: styles.text}, clients.map(row => row.name).join(' and ')),
      h(Text, {style: styles.text, accessibilityLiveRegion: 'polite'}, messages[state.phase] || 'Your package remains saved.'),
      state.busy ? h(ActivityIndicator, {color: colors.accent, accessibilityLabel: state.phase === 'sending' ? 'Confirming package delivery' : 'Checking saved signing attempt'}) : null,
      state.review ? h(View, {style: {gap: 14}},
        h(Text, {accessibilityRole: 'header', style: styles.text}, 'Reviewed documents'),
        ...state.review.documents.map(row => h(View, {key: row.index, style: styles.card},
          h(Text, {style: styles.text}, `${row.index + 1}. ${row.documentNames.join('; ')}`),
          h(Text, {style: styles.muted}, `${row.pageCount} ${row.pageCount === 1 ? 'page' : 'pages'} · Opened`))),
        h(Text, {accessibilityRole: 'header', style: styles.text}, 'Signers'),
        ...state.review.recipients.map(row => h(View, {key: row.id, style: styles.card}, h(Text, {selectable: true, style: styles.text}, row.name),
          h(Text, {selectable: true, style: styles.muted}, row.email)))) : null,
      confirming ? h(Text, {style: styles.text}, 'One signature request will be emailed to everyone listed above at the same time.') : null,
      confirming ? h(Pressable, {accessibilityRole: 'checkbox', accessibilityLabel: 'I confirm these documents and signer email addresses',
        accessibilityState: {checked: state.confirmed, disabled: state.busy}, disabled: state.busy, style: styles.card,
        onPress: () => {if (current() && !model.getSnapshot().busy) model.setConfirmed(!model.getSnapshot().confirmed);}},
        h(Text, {style: styles.text}, `${state.confirmed ? '☑' : '☐'} I confirm these documents and signer email addresses`)) : null,
      state.attempt?.testMode === true ? h(Text, {style: styles.text}, 'This request used signing test mode.') : null,
      state.outputMessage ? h(Text, {style: styles.text, accessibilityLiveRegion: 'polite'}, state.outputMessage) : null,
      state.error ? h(Text, {style: {...styles.text, color: colors.red}, accessibilityLiveRegion: 'polite'}, state.error) : null),
      h(View, {style: {padding: 16, gap: 8, borderTopWidth: 1, borderColor: colors.line}},
        confirming ? button(state.recovery ? 'Send saved request' : 'Send to these signers', () => model.send(), !state.canSend) : null,
        state.canRecover && typeof onReviewSaved === 'function' ? button('Review saved request', () => model.reviewSaved(onReviewSaved), state.busy) : null,
        !confirming && state.phase !== 'sending' && state.phase !== 'loading' ? button('Check saved signing attempt', () => model.checkStatus(), state.busy) : null,
        state.completedAvailable ? button('Open signed package', () => model.openCompleted(), !state.canOpenCompleted) : null,
        state.completedAvailable ? button('Print signed package', () => model.openCompleted('print'), !state.canOpenCompleted) : null,
        state.completedAvailable ? button('Share signed package', () => model.openCompleted('share'), !state.canOpenCompleted) : null,
        terminal && typeof onComplete === 'function' ? button('Done', () => model.complete(onComplete), state.busy || state.completed) : null,
        state.canReview && typeof onBack === 'function' ? button('Back to document review', back, state.busy) : null,
        button('Close', close, state.busy)));
  };
}
