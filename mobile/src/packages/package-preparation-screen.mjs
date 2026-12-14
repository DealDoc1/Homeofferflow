import {preparedSourceKey} from './package-preparation.mjs';
export function createPackagePreparationScreen({React, SafeAreaView, ScrollView, View, Text, Pressable, ActivityIndicator, BackHandler, colors}) {
  const h = React.createElement, {useState, useRef, useEffect} = React;
  const styles = {screen: {flex: 1, backgroundColor: colors.paper}, content: {padding: 20, gap: 12},
    title: {color: colors.ink, fontSize: 24, fontWeight: '700'}, text: {color: colors.ink, fontSize: 16, lineHeight: 23},
    muted: {color: colors.muted, fontSize: 14, lineHeight: 21}, error: {color: colors.red, fontSize: 16, lineHeight: 23},
    card: {backgroundColor: colors.card, padding: 14, borderRadius: 8, gap: 8},
    button: {backgroundColor: colors.accent, padding: 14, borderRadius: 8, minHeight: 48, justifyContent: 'center'},
    buttonText: {color: colors.accentText, fontSize: 16, fontWeight: '700'}};
  return function PackagePreparationScreen({model, onBack, onPrepare, onContinue, canPrepareDocument = () => true, ownsModel = true, notice = '', onPackageVisible}) {
    const ref = useRef(null); if (ref.current?.model !== model) ref.current = {model, active: true};
    const token = ref.current, current = () => ref.current === token && token.active && model.isCurrent();
    const [snapshot, setSnapshot] = useState(() => ({model, state: model.getSnapshot()}));
    const state = snapshot.model === model ? snapshot.state : model.getSnapshot();
    useEffect(() => {token.active = true; const off = model.subscribe(value => {if (current()) setSnapshot({model, state: value});});
      void model.load(); return () => {token.active = false; off(); Promise.resolve().then(() => {if (!token.active && ownsModel) model.dispose();});};}, [model, ownsModel]);
    const back = () => {if (current() && !model.getSnapshot().busy) onBack();};
    useEffect(() => {const listener = BackHandler?.addEventListener('hardwareBackPress', () => {back(); return true;}); return () => listener?.remove();}, [model, onBack]);
    if (!current()) return null;
    const button = (label, action, disabled = false) => h(Pressable, {accessibilityRole: 'button', accessibilityLabel: label, disabled,
      accessibilityState: {disabled, busy: state.busy}, style: {...styles.button, opacity: disabled ? 0.5 : 1}, onPress: () => {if (current() && !model.getSnapshot().busy && !disabled) return action();}}, h(Text, {style: styles.buttonText}, label));
    const visible = state.phase === 'ready' || state.phase === 'review', reviewing = state.phase === 'review';
    return h(SafeAreaView, {style: styles.screen}, h(ScrollView, {style: {flex: 1}, contentContainerStyle: styles.content},
      h(Text, {accessibilityRole: 'header', style: styles.title}, reviewing ? 'Review prepared forms' : 'Prepare package documents'),
      h(Text, {selectable: true, style: styles.text}, state.package.clientInfo.parties.map(row => row.name).join(' and ')),
      state.busy ? h(ActivityIndicator, {color: colors.accent, accessibilityLabel: 'Checking saved package documents'}) : null,
      state.message ? h(Text, {accessibilityLiveRegion: 'polite', style: styles.text}, state.message) : null,
      notice ? h(Text, {accessibilityLiveRegion: 'polite', style: styles.text}, notice) : null,
      visible ? h(View, {key: state.package.id + ':' + state.package.version + ':' + state.package.updatedAt, style: {gap: 12},
        onLayout: () => {if (current() && model.getSnapshot().package?.version === state.package.version) void onPackageVisible?.(state.package);}}, h(Text, {accessibilityRole: 'header', style: styles.text}, 'Selected documents'),
        ...state.documents.map(row => h(View, {key: row.code, style: styles.card}, h(Text, {style: styles.text}, `${row.code} — ${row.name}`),
          row.code === 'IABS' ? h(Text, {style: styles.muted}, 'Information-only pages from your saved Profile; no signature fields.')
            : !reviewing && state.canPrepare && typeof onPrepare === 'function' ? h(View, {style: {gap: 8}},
              button(['TREC-55-1','TREC-61-0'].includes(row.code)?`Open seller disclosures for ${row.code}`:`Prepare ${row.code}`, () => model.prepare(row.code, onPrepare), state.busy || !canPrepareDocument(row.code)),
              ['TREC-55-1','TREC-61-0'].includes(row.code)&&canPrepareDocument(row.code)?h(Text,{style:styles.muted},'Choose a saved disclosure reviewed by its seller. Draft answers must be reviewed before they can be included.') : null,
              !canPrepareDocument(row.code) ? h(Text, {style: styles.muted}, 'Preparation is unavailable for this document.') : null) : null)),
        !state.selectionValid ? h(Text, {style: styles.text}, 'Review the saved document selection before preparing this package.')
          : !state.canPrepare ? h(Text, {style: styles.text}, 'This package has a signing record or is closed. Check its signing progress before making changes.') : null,
        state.canPrepare ? h(Text, {accessibilityRole: 'header', style: styles.text}, reviewing ? 'Chosen saved forms' : 'Choose saved forms') : null,
        state.canPrepare && !state.candidates.length ? h(Text, {style: styles.text}, 'No matching prepared forms were found. Prepare the selected documents, then refresh saved forms.') : null,
        ...state.candidates.filter(row => !reviewing || state.selected.includes(preparedSourceKey(row))).map(row => {
          const key = preparedSourceKey(row), checked = state.selected.includes(key), disabled = state.busy || reviewing || row.signingAvailability === 'other_request';
          return h(Pressable, {key, accessibilityRole: 'checkbox', accessibilityLabel: `${row.formCode}: ${row.documentCodes.join(', ')}; saved ${row.updatedAt}`,
            accessibilityState: {checked, disabled}, disabled, style: styles.card, onPress: () => {if (current() && !disabled) model.toggle(key);}},
          h(Text, {style: styles.text}, `${checked ? '☑' : '☐'} ${row.formCode}`), h(Text, {style: styles.text}, `Includes: ${row.documentCodes.join(', ')}`),
          h(Text, {style: styles.muted}, `Saved ${row.updatedAt}`),
          row.signingAvailability === 'other_request' ? h(Text, {style: styles.text}, 'Already used in another signature request. Prepare a new copy.')
            : row.signingAvailability === 'this_package' ? h(Text, {style: styles.muted}, 'Saved for this package’s signature request.') : null);
        }),
        reviewing ? h(Text, {style: styles.text}, 'These saved forms match the package. Review their PDFs before requesting signatures. Nothing was sent.') : null) : null),
      h(View, {style: {padding: 16, borderTopWidth: 1, borderColor: colors.line, gap: 8}},
        state.error ? h(Text, {style: styles.error, accessibilityLiveRegion: 'polite'}, state.error) : null,
        reviewing ? button('Change saved-form choices', () => model.edit(), state.busy) : null,
        reviewing && typeof onContinue === 'function' ? button('Continue to document review', () => model.continue(onContinue), state.busy || state.continued) : null,
        state.phase === 'ready' && state.canPrepare ? button('Check selected forms', () => model.review(), state.busy || !state.selected.length) : null,
        button('Refresh saved forms', () => model.load(), state.busy), button('Back', back, state.busy)));
  };
}
