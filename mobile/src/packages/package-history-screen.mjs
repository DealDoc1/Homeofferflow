import {PACKAGE_TRANSACTION_LABELS} from './document-package-library.mjs';
import {packageHistoryStatus} from './package-history.mjs';
export function createPackageHistoryScreen({React, SafeAreaView, ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, BackHandler, colors}) {
  const h = React.createElement, {useState, useRef, useEffect} = React;
  const styles = {screen: {flex: 1, backgroundColor: colors.paper}, content: {padding: 20, gap: 14},
    title: {color: colors.ink, fontSize: 26, fontWeight: '700'}, text: {color: colors.ink, fontSize: 16, lineHeight: 23}, muted: {color: colors.muted, fontSize: 14, lineHeight: 21},
    search: {color: colors.ink, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, padding: 13, fontSize: 16, borderRadius: 10},
    card: {backgroundColor: colors.card, padding: 14, borderRadius: 10, gap: 8},
    button: {backgroundColor: colors.accent, padding: 13, borderRadius: 10, minHeight: 48}, label: {color: colors.accentText, textAlign: 'center', fontSize: 16, fontWeight: '700'}};
  return function PackageHistoryScreen({model, onBack, onOpen, onCreate}) {
    const ref = useRef(null); if (ref.current?.model !== model) ref.current = {model, active: true};
    const token = ref.current, current = () => ref.current === token && token.active && model.isCurrent();
    const [snapshot, setSnapshot] = useState(() => ({model, state: model.getSnapshot()}));
    const state = snapshot.model === model ? snapshot.state : model.getSnapshot();
    useEffect(() => {token.active = true; const off = model.subscribe(value => {if (current()) setSnapshot({model, state: value});});
      void model.load(); return () => {token.active = false; off(); Promise.resolve().then(() => {if (!token.active) void Promise.resolve(model.dispose()).catch(() => {});});};}, [model]);
    const back = () => {if (current() && !model.getSnapshot().busy) onBack?.();};
    useEffect(() => {const listener = BackHandler?.addEventListener('hardwareBackPress', () => {back(); return true;}); return () => listener?.remove();}, [model, onBack]);
    if (!current()) return null;
    const button = (label, action, disabled = false, visibleLabel = label) => h(Pressable, {accessibilityRole: 'button', accessibilityLabel: label, disabled,
      accessibilityState: {disabled, busy: state.busy}, style: {...styles.button, opacity: disabled ? 0.5 : 1},
      onPress: () => {if (current() && !model.getSnapshot().busy && !disabled) return action();}}, h(Text, {style: styles.label}, visibleLabel));
    return h(SafeAreaView, {style: styles.screen}, h(ScrollView, {style: {flex: 1}, contentContainerStyle: styles.content, keyboardShouldPersistTaps: 'handled'},
      h(Text, {accessibilityRole: 'header', style: styles.title}, 'Saved document packages'),
      h(Text, {style: styles.text}, 'Open a package to continue its documents or check its signature request.'),
      h(TextInput, {accessibilityLabel: 'Search loaded packages', placeholder: 'Search loaded clients, address or forms', placeholderTextColor: colors.muted,
        value: state.query, onChangeText: value => {if (current()) model.setQuery(value);}, style: styles.search, maxLength: 180, autoCorrect: false, autoCapitalize: 'none'}),
      h(Text, {style: styles.muted, accessibilityLiveRegion: 'polite'}, `${state.visible.length} shown · ${state.packages.length} loaded${state.hasMore ? ' · Older packages available' : ''}`),
      state.busy ? h(ActivityIndicator, {color: colors.accent, accessibilityLabel: state.openingId ? 'Opening current saved package' : 'Loading saved packages'}) : null,
      ...state.visible.map(row => h(View, {key: row.id, style: styles.card},
        h(Text, {style: styles.text, selectable: true}, row.clientNames.join(' and ')),
        h(Text, {style: styles.text}, `${PACKAGE_TRANSACTION_LABELS[row.transaction]} package · ${packageHistoryStatus(row)}`),
        row.propertyAddress ? h(Text, {style: styles.text, selectable: true}, row.propertyAddress) : null,
        h(Text, {style: styles.muted}, row.documents.join(' · ')),
        h(Text, {style: styles.muted}, 'Updated ' + new Date(row.updatedAt).toLocaleDateString('en-US', {year: 'numeric', month: 'short', day: 'numeric'})),
        button(`Open package for ${row.clientNames.join(' and ')}`, () => model.open(row.id, onOpen), state.busy || typeof onOpen !== 'function', 'Open package'))),
      !state.busy && !state.visible.length && state.phase === 'ready' ? h(Text, {style: styles.text}, state.query.trim()
        ? state.hasMore ? 'No matches in loaded packages. Load older packages or change your search.' : 'No matching packages. Try a client, address or form number.'
        : 'No saved packages yet. Create a document package to get started.') : null,
      state.error ? h(Text, {style: styles.text, accessibilityLiveRegion: 'polite'}, state.error) : null,
      state.hasMore ? button('Load older packages', () => model.loadMore(), state.busy) : null,
      button('Refresh packages', () => model.load(), state.busy)),
      h(View, {style: {padding: 16, gap: 8, borderTopWidth: 1, borderColor: colors.line}},
        typeof onCreate === 'function' ? button('Create document package', onCreate, state.busy) : null,
        button('Back', back, state.busy)));
  };
}
