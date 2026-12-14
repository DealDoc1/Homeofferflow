import {filterDocumentLibrary} from './document-search.mjs';
import {PACKAGE_TRANSACTION_LABELS, packageDocumentChoice} from './document-package-library.mjs';

export function createDocumentPackageLibraryScreen({React, SafeAreaView, ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, BackHandler, colors}) {
  const h = React.createElement, {useState, useRef, useEffect} = React;
  const styles = {screen: {flex: 1, backgroundColor: colors.paper}, content: {padding: 20, gap: 12},
    title: {color: colors.ink, fontSize: 24, fontWeight: '700'}, text: {color: colors.ink, fontSize: 16, lineHeight: 23},
    muted: {color: colors.muted, fontSize: 14, lineHeight: 21}, error: {color: colors.red, fontSize: 16, lineHeight: 23},
    search: {color: colors.ink, backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 8, minHeight: 48, padding: 12, fontSize: 16},
    row: {padding: 14, minHeight: 48, backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 8, gap: 5},
    action: {padding: 14, minHeight: 48, borderRadius: 8, backgroundColor: colors.accent, justifyContent: 'center'},
    actionText: {color: colors.accentText, fontSize: 16, fontWeight: '700'}, choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
    chip: {minHeight: 44, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card}};
  return function DocumentPackageLibraryScreen({library, onBack, onContinue}) {
    const ref = useRef(null); if (ref.current?.library !== library) ref.current = {library, active: true};
    const token = ref.current, current = () => ref.current === token && token.active && library.isCurrent();
    const [snapshot, setSnapshot] = useState(() => ({library, value: library.getSnapshot()}));
    const state = snapshot.library === library ? snapshot.value : library.getSnapshot();
    useEffect(() => {token.active = true; const off = library.subscribe(value => {if (current()) setSnapshot({library, value});});
      void library.load(); return () => {token.active = false; off(); Promise.resolve().then(() => {if (!token.active) library.dispose();});};}, [library]);
    const back = () => {if (current() && !library.getSnapshot().busy) onBack();};
    useEffect(() => {const listener = BackHandler?.addEventListener('hardwareBackPress', () => {back(); return true;}); return () => listener?.remove();}, [library, onBack]);
    if (!current()) return null;
    const button = (label, action, disabled = false) => h(Pressable, {accessibilityRole: 'button', accessibilityLabel: label,
      accessibilityState: {disabled, busy: state.busy}, disabled, style: styles.action,
      onPress: () => {if (current() && !library.getSnapshot().busy) return action();}}, h(Text, {style: styles.actionText}, label));
    const documents = state.catalog?.documents || [];
    const matches = filterDocumentLibrary(documents, state.query);
    const selected = state.selectedCodes.map(code => ({code, name: documents.find(row => row.code === code)?.name || 'Document no longer in the library'}));
    const unavailable = selected.filter(row => {const item = documents.find(value => value.code === row.code); return !item || !packageDocumentChoice(item, state.transaction, state.catalog).enabled;});
    const review = state.phase === 'review';
    const selectedList = (rows, title, removable) => h(View, {style: {gap: 8}}, h(Text, {accessibilityRole: 'header', style: styles.text}, title),
      ...rows.map(row => h(View, {key: row.code, style: styles.row}, h(Text, {style: styles.text}, row.name), h(Text, {style: styles.muted}, row.code),
        removable ? button(`Remove ${row.code}`, () => library.toggle(row.code), state.busy) : null)));
    return h(SafeAreaView, {style: styles.screen}, h(ScrollView, {style: {flex: 1}, contentContainerStyle: styles.content, keyboardShouldPersistTaps: 'handled'},
      h(Text, {accessibilityRole: 'header', style: styles.title}, review ? 'Review document selection' : 'Custom Document Package'),
      h(Text, {style: styles.text}, review ? `${PACKAGE_TRANSACTION_LABELS[state.transaction]} · ${selected.length} selected` : 'Choose the documents for this client engagement. Changing the transaction clears your selection.'),
      state.busy ? h(ActivityIndicator, {color: colors.accent, accessibilityLabel: 'Checking document library'}) : null,
      !review ? h(View, {style: styles.choices}, ...Object.entries(PACKAGE_TRANSACTION_LABELS).map(([id, label]) => h(Pressable, {key: id,
        accessibilityRole: 'radio', accessibilityLabel: label, accessibilityState: {checked: state.transaction === id, disabled: state.busy}, disabled: state.busy,
        onPress: () => {if (current()) library.setTransaction(id);}, style: [styles.chip, state.transaction === id && {borderColor: colors.accent}]}, h(Text, {style: styles.text}, `${state.transaction === id ? '●' : '○'} ${label}`)))) : null,
      !review && state.catalog ? h(TextInput, {accessibilityLabel: 'Search document library', placeholder: 'Search by form or document name', placeholderTextColor: colors.muted,
        value: state.query, editable: !state.busy, maxLength: 180, autoCapitalize: 'none', autoCorrect: false, style: styles.search,
        onChangeText: value => {if (current()) library.setQuery(value);}}) : null,
      !review && state.catalog ? h(Text, {accessibilityLiveRegion: 'polite', style: styles.muted}, `${matches.length} documents shown · ${selected.length} selected`) : null,
      !review && unavailable.length ? selectedList(unavailable, 'Unavailable selections — remove before continuing', true) : null,
      ...(!review ? matches.map(row => {const choice = packageDocumentChoice(row, state.transaction, state.catalog), checked = state.selectedCodes.includes(row.code), disabled = state.busy || !choice.enabled && !checked;
        return h(Pressable, {key: row.code, accessibilityRole: 'checkbox', accessibilityLabel: `${row.code}: ${row.name}`, accessibilityHint: choice.note,
          accessibilityState: {checked, disabled}, disabled, style: [styles.row, checked && {borderColor: colors.accent}],
          onPress: () => {if (current()) library.toggle(row.code);}}, h(Text, {style: styles.text}, `${checked ? '☑' : '☐'} ${row.name}`), h(Text, {style: styles.muted}, row.code), h(Text, {style: styles.muted}, choice.note));}) : []),
      !review && state.catalog && !matches.length ? h(Text, {style: styles.text}, 'No matching documents. Try a form number or another name.') : null,
      review && selected.length ? selectedList(selected, 'Selected documents', false) : null,
      review ? h(Text, {style: styles.text}, 'Selection checked. No document has been saved, prepared or sent. Complete the client details and document terms before requesting signatures.') : null,
      state.catalog ? h(Text, {style: styles.muted}, state.catalog.selectionRules.note) : null,
      button(state.catalog ? 'Refresh library' : 'Load document library', () => library.load(), state.busy)),
      h(View, {style: {padding: 16, gap: 8, borderTopWidth: 1, borderColor: colors.line}},
        state.error ? h(Text, {accessibilityLiveRegion: 'polite', style: styles.error}, state.error) : null,
        review ? button('Change selection', () => library.edit(), state.busy) : state.catalog ? button(`Review selection (${selected.length})`, () => library.review(), state.busy || !selected.length) : null,
        review && typeof onContinue === 'function' ? button('Continue to client details', () => library.continue(onContinue), state.busy || state.continued) : null,
        button('Back', back, state.busy)));
  };
}
