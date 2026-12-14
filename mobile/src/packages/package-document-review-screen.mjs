export function createPackageDocumentReviewScreen({React, SafeAreaView, ScrollView, View, Text, Pressable, ActivityIndicator, BackHandler, colors}) {
  const h = React.createElement, {useState, useEffect, useRef} = React;
  const styles = {screen: {flex: 1, backgroundColor: colors.paper}, content: {padding: 20, gap: 14},
    title: {color: colors.ink, fontSize: 26, fontWeight: '700'}, text: {color: colors.ink, fontSize: 16},
    muted: {color: colors.muted, fontSize: 14}, card: {padding: 16, borderWidth: 1, borderColor: colors.line, borderRadius: 12, gap: 10},
    button: {backgroundColor: colors.gold, padding: 13, borderRadius: 10, minHeight: 48},
    buttonText: {color: colors.accentText, textAlign: 'center', fontWeight: '700', fontSize: 16}};
  return function PackageDocumentReviewScreen({model, onBack, onContinue}) {
    const ref = useRef(null); if (ref.current?.model !== model) ref.current = {model, active: true};
    const token = ref.current, current = () => ref.current === token && token.active && model.isCurrent();
    const [snapshot, setSnapshot] = useState(() => ({model, state: model.getSnapshot()}));
    const state = snapshot.model === model ? snapshot.state : model.getSnapshot();
    useEffect(() => {token.active = true; const off = model.subscribe(value => {if (current()) setSnapshot({model, state: value});});
      void model.load(); return () => {token.active = false; off(); Promise.resolve().then(() => {if (!token.active) void model.dispose().catch(() => {});});};}, [model]);
    const back = () => {if (current() && !model.getSnapshot().busy) onBack?.();};
    useEffect(() => {const listener = BackHandler?.addEventListener('hardwareBackPress', () => {back(); return true;}); return () => listener?.remove();}, [model, onBack]);
    if (!current()) return null;
    const button = (label, action, disabled = false) => h(Pressable, {accessibilityRole: 'button', accessibilityLabel: label,
      accessibilityState: {disabled, busy: state.busy}, disabled, style: {...styles.button, opacity: disabled ? 0.5 : 1},
      onPress: () => {if (current() && !model.getSnapshot().busy && !disabled) return action();}}, h(Text, {style: styles.buttonText}, label));
    return h(SafeAreaView, {style: styles.screen}, h(ScrollView, {style: {flex: 1}, contentContainerStyle: styles.content},
      h(Text, {accessibilityRole: 'header', style: styles.title}, state.review?.nativePackageRecoveryVersion === 1 ? 'Review saved request PDFs' : 'Review package documents'),
      h(Text, {style: styles.text}, state.review?.nativePackageRecoveryVersion === 1 ? 'Open every PDF again before confirming the existing signature request. Reviewing does not send invitations.' : 'Open every PDF before continuing to the signature details. Nothing has been sent.'),
      state.busy ? h(ActivityIndicator, {accessibilityLabel: 'Checking package documents', color: colors.gold}) : null,
      state.review ? h(View, {style: {gap: 14}},
        h(Text, {selectable: true, style: styles.text}, state.review.package.clientInfo.parties.map(row => row.name).join(' and ')),
        ...state.review.documents.map(row => h(View, {key: row.index, style: styles.card},
          h(Text, {accessibilityRole: 'header', style: styles.text}, `${row.index + 1}. ${row.documentNames[row.documentCodes.indexOf(row.formCode)]} (${row.formCode})`),
          h(Text, {style: styles.text}, `Includes: ${row.documentNames.join('; ')}`),
          h(Text, {style: styles.muted}, `${row.pageCount} ${row.pageCount === 1 ? 'page' : 'pages'} · ${state.viewed.includes(row.index) ? 'Opened' : 'Not opened'}`),
          row.informationOnly.includes('IABS') ? h(Text, {style: styles.text}, 'IABS is included for information and has no signature fields.') : null,
          state.cleanupPending?.includes(row.index) ? button(`Check saved form ${row.index + 1}`, () => model.confirmViewed(row.index), state.busy || state.continued) : null,
          button(`Open PDF ${row.index + 1}`, () => model.open(row.index), state.busy || state.continued),
          button(`Print PDF ${row.index + 1}`, () => model.open(row.index, 'print'), state.busy || state.continued),
          button(`Share PDF ${row.index + 1}`, () => model.open(row.index, 'share'), state.busy || state.continued))),
        h(Text, {accessibilityRole: 'header', style: styles.text}, 'Signers'),
        ...state.review.recipients.map(row => h(View, {key: row.id, style: {gap: 4}}, h(Text, {selectable: true, style: styles.text}, row.name),
          h(Text, {selectable: true, style: styles.muted}, row.email))),
        h(Text, {style: styles.text}, 'Invitations go to all signers at the same time after you confirm sending.')) : null,
      state.error ? h(Text, {style: styles.text, accessibilityLiveRegion: 'polite'}, state.error) : null,
      state.outputMessage ? h(Text, {style: styles.text, accessibilityLiveRegion: 'polite'}, state.outputMessage) : null),
      h(View, {style: {padding: 16, gap: 8, borderTopWidth: 1, borderColor: colors.line}},
        typeof onContinue === 'function' ? button('Continue to signature details', () => model.continue(onContinue), state.busy || !state.canContinue) : null,
        button('Reload documents', () => model.load(), state.busy), button('Back', back, state.busy)));
  };
}
