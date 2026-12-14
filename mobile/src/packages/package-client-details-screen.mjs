import {PACKAGE_TRANSACTION_LABELS} from './document-package-library.mjs';

const offline = Object.freeze({available: async () => false, suggest: async () => [],
  details: async () => {throw Error('Unavailable');}, createSessionToken: () => {throw Error('Unavailable');}});

export function createPackageClientDetailsScreen({React, SafeAreaView, ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, BackHandler, Alert, AddressInput, colors}) {
  if (!AddressInput || !Alert?.alert) throw TypeError('Native address and close-confirmation adapters are required.');
  const h = React.createElement, {useState, useRef, useEffect} = React;
  const styles = {screen: {flex: 1, backgroundColor: colors.paper}, content: {padding: 20, gap: 12},
    title: {color: colors.ink, fontSize: 24, fontWeight: '700'}, text: {color: colors.ink, fontSize: 16, lineHeight: 23},
    muted: {color: colors.muted, fontSize: 14, lineHeight: 21}, error: {color: colors.red, fontSize: 16, lineHeight: 23},
    input: {color: colors.ink, backgroundColor: colors.card, minHeight: 48, padding: 12, borderColor: colors.line, borderWidth: 1, borderRadius: 8, fontSize: 16},
    card: {backgroundColor: colors.card, borderRadius: 8, padding: 14, gap: 8},
    button: {backgroundColor: colors.accent, borderRadius: 8, padding: 14, minHeight: 48, justifyContent: 'center'},
    buttonText: {color: colors.accentText, fontWeight: '700', fontSize: 16}};
  return function PackageClientDetailsScreen({model, onBack, onContinue}) {
    const ref = useRef(null); if (ref.current?.model !== model) {
      if (ref.current) {ref.current.active = false; ref.current.prompt = null;}
      ref.current = {model, active: true, closed: false, prompt: null};
    }
    const token = ref.current, current = () => ref.current === token && token.active && !token.closed && model.isCurrent();
    const interactive = () => current() && !token.prompt;
    const [snapshot, setSnapshot] = useState(() => ({model, value: model.getSnapshot()}));
    const state = snapshot.model === model ? snapshot.value : model.getSnapshot();
    useEffect(() => {token.active = true; const off = model.subscribe(value => {if (current()) setSnapshot({model, value});});
      void model.load(); return () => {token.active = false; token.prompt = null; off(); Promise.resolve().then(() => {if (!token.active) model.dispose();});};}, [model]);
    const leave = () => {
      if (!interactive() || model.getSnapshot().busy) return;
      token.closed = true; onBack();
    };
    const back = () => {
      if (!interactive() || model.getSnapshot().busy) return;
      if (!model.hasUnsavedDetails()) return leave();
      const prompt = {}; token.prompt = prompt;
      const settle = discard => {
        if (!current() || token.prompt !== prompt) return;
        token.prompt = null; if (discard) leave();
      };
      Alert.alert('Leave client details?', 'Unsaved entries will be cleared. Any saved package and its recovery reference are kept.',
        [{text: 'Keep editing', style: 'cancel', onPress: () => settle(false)},
          {text: 'Leave', style: 'destructive', onPress: () => settle(true)}],
        {cancelable: true, onDismiss: () => settle(false)});
    };
    useEffect(() => {const listener = BackHandler?.addEventListener('hardwareBackPress', () => {back(); return true;}); return () => listener?.remove();}, [model, onBack]);
    if (!current()) return null;
    const button = (label, action, disabled = false) => h(Pressable, {accessibilityRole: 'button', accessibilityLabel: label,
      disabled, accessibilityState: {disabled, busy: state.busy}, style: styles.button,
      onPress: () => {if (interactive() && !disabled && !model.getSnapshot().busy) return action();}}, h(Text, {style: styles.buttonText}, label));
    const editing = state.phase === 'editing', reviewing = state.phase === 'review', saved = state.phase === 'saved';
    const info = saved ? state.package.clientInfo : reviewing ? state.validated.clientInfo : state.details.clientInfo;
    const tracked = saved && (state.package.deliveryTracked || state.package.deliveryReserved || !['draft', 'ready_for_review'].includes(state.package.status));
    const client = (party, index) => h(View, {key: index, style: styles.card}, h(Text, {accessibilityRole: 'header', style: styles.text}, `Client ${index + 1}`),
      editing ? h(View, {style: {gap: 8}},
        h(Text, {style: styles.text}, 'Legal name'), h(TextInput, {key: 'name', accessibilityLabel: `Client ${index + 1} legal name`, value: party.name,
          editable: !state.busy, maxLength: 360, autoCapitalize: 'words', autoCorrect: false, style: styles.input,
          onChangeText: value => {if (interactive()) model.changeClient(index, 'name', value);}}),
        h(Text, {style: styles.text}, 'Email'), h(TextInput, {key: 'email', accessibilityLabel: `Client ${index + 1} email`, value: party.email,
          editable: !state.busy, maxLength: 508, autoCapitalize: 'none', autoCorrect: false, keyboardType: 'email-address', autoComplete: 'email', textContentType: 'emailAddress', style: styles.input,
          onChangeText: value => {if (interactive()) model.changeClient(index, 'email', value);}}))
        : h(View, {style: {gap: 5}}, h(Text, {selectable: true, style: styles.text}, party.name), h(Text, {selectable: true, style: styles.text}, party.email)));
    return h(SafeAreaView, {style: styles.screen}, h(ScrollView, {style: {flex: 1}, contentContainerStyle: styles.content, keyboardShouldPersistTaps: 'handled'},
      h(Text, {accessibilityRole: 'header', style: styles.title}, saved ? 'Saved document package' : reviewing ? 'Review client details' : 'Client details'),
      h(Text, {style: styles.muted}, `${PACKAGE_TRANSACTION_LABELS[state.details.transaction]} · ${state.details.documents.join(', ')}`),
      state.busy ? h(ActivityIndicator, {color: colors.accent, accessibilityLabel: state.phase === 'saving' ? 'Saving package' : 'Checking package details'}) : null,
      state.message ? h(Text, {accessibilityLiveRegion: 'polite', style: styles.text}, state.message) : null,
      editing || reviewing || saved ? h(View, {style: {gap: 12}}, ...info.parties.map(client),
        editing ? button(info.parties.length === 1 ? 'Add a second client' : 'Remove second client', () => model.setClientCount(info.parties.length === 1 ? 2 : 1), state.busy) : null,
        h(Text, {style: styles.text}, 'Property address (optional)'),
        editing ? h(AddressInput, {fieldId: 'packagePropertyAddress', contextKey: model, value: info.propertyAddress,
          lookup: model.addressLookup() || offline, disabled: state.busy,
          onChangeText: value => {if (interactive()) model.changeAddress(value);},
          onSelectAddress: value => {if (interactive()) model.chooseAddress(value);},
          // Settle an in-flight lookup even when the native leave prompt is open.
          onSelecting: value => {if (current() && (!token.prompt || value === false)) model.addressSelecting(value);},
          inputProps: {accessibilityLabel: 'Property address (optional)', placeholder: 'Street address', placeholderTextColor: colors.muted, maxLength: 800, style: styles.input}})
          : h(Text, {selectable: true, style: styles.text}, info.propertyAddress || 'No property address added.'),
        reviewing ? h(Text, {style: styles.text}, 'Save these client details and the selected documents as a draft. Complete each document’s terms before requesting any signatures.') : null,
        saved ? h(Text, {style: styles.text}, tracked ? 'This package has a signing record or reserved delivery. Open it to check its current progress.' : 'This draft is saved. No invitations were sent by this step.') : null) : null,
      state.phase === 'blocked' ? h(Text, {style: styles.text}, 'Check the saved package to recover this same attempt.') : null),
      h(View, {style: {padding: 16, borderTopWidth: 1, borderColor: colors.line, gap: 8}},
        state.error ? h(Text, {accessibilityLiveRegion: 'polite', style: styles.error}, state.error) : null,
        editing ? button('Review client details', () => model.review(), state.busy || state.addressSelecting) : null,
        reviewing ? button('Edit client details', () => model.edit(), state.busy) : null,
        reviewing ? button(state.package ? 'Save changes' : 'Save package draft', () => model.save(), state.busy) : null,
        saved && model.canEditSaved() ? button('Edit saved client details', () => model.editSaved(), state.busy) : null,
        saved && typeof onContinue === 'function' ? button(tracked ? 'Open saved package' : 'Continue to document preparation', () => model.continue(onContinue), state.busy || state.continued || state.needsRefresh) : null,
        saved || state.phase === 'blocked' ? button(saved ? 'Refresh saved package' : 'Check saved package', () => model.load(), state.busy) : null,
        button('Back', back, state.busy)));
  };
}
