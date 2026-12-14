const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const offline = Object.freeze({available: async () => false, suggest: async () => [], details: async () => {throw Error('Unavailable');}, createSessionToken: () => {throw Error('Unavailable');}});
export function createConsumerInterviewScreen({React, SafeAreaView, ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, BackHandler, Alert, Keyboard, AddressInput, DateInput, colors, prepareLabel = 'Prepare document', savedMessage = null, invalidCodes = ['standalone_answers_invalid', 'standalone_source_changed'], omitEmptyReview = false, allowBlankChoice = false, compactChoices = false}) {
  if (!Alert?.alert || !AddressInput) throw TypeError('Native address and discard-confirmation adapters are required.');
  const h = React.createElement, {useState, useRef, useEffect} = React;
  const styles = {screen: {flex: 1, backgroundColor: colors.paper}, content: {padding: 20, gap: 12},
    title: {color: colors.ink, fontSize: 24, fontWeight: '700'}, text: {color: colors.ink, fontSize: 16, lineHeight: 23},
    muted: {color: colors.muted, fontSize: 14, lineHeight: 21}, error: {color: colors.red, fontSize: 16, lineHeight: 23},
    card: {backgroundColor: colors.card, padding: 14, borderRadius: 8, gap: 8},
    input: {color: colors.ink, backgroundColor: colors.card, padding: 12, minHeight: 48, fontSize: 16, borderRadius: 8},
    button: {backgroundColor: colors.accent, padding: 14, borderRadius: 8, minHeight: 48, justifyContent: 'center'},
    label: {color: colors.accentText, fontSize: 16, fontWeight: '700'}};
  return function ConsumerInterviewScreen({model, userId, sourceId, sourceRevision, isCurrent, addressLookup, onSave, onRecover, onSaved, onClose, editingSavedAgreement=false, savedActionLabel = 'Return to document package'}) {
    if (!uuid(sourceId) || typeof sourceRevision !== 'string' || !sourceRevision || typeof isCurrent !== 'function' || typeof onSave !== 'function' || typeof onRecover !== 'function' || typeof onClose !== 'function') throw TypeError('Owned source and save/recovery callbacks are required.');
    const ref = useRef(null), latest = useRef(null), scroll = useRef(null); latest.current = {isCurrent};
    if (ref.current?.model !== model || ref.current.sourceId !== sourceId || ref.current.sourceRevision !== sourceRevision || ref.current.userId !== userId) {
      if (ref.current) {ref.current.active = false; ref.current.prompt = null;}
      ref.current = {model, sourceId, sourceRevision, userId, active: true, closed: false, busy: false, uncertain: false, saved: false, selecting: false, prompt: null};
    }
    const context = ref.current, current = () => ref.current === context && context.active && !context.closed && model.userId === userId && latest.current.isCurrent();
    const initial = () => ({index: 0, busy: false, uncertain: false, saved: null, errors: {}, message: ''});
    const [snapshot, setSnapshot] = useState(() => ({context, state: initial()}));
    const state = snapshot.context === context ? snapshot.state : initial();
    const update = changes => {if (current()) setSnapshot(old => ({context, state: {...(old.context === context ? old.state : initial()), ...changes}}));};
    useEffect(() => {context.active = true; return () => {context.active = false; context.prompt = null;};}, [context]);
    useEffect(() => {
      if (!current()) return;
      Keyboard?.dismiss?.();
      scroll.current?.scrollTo?.({y: 0, animated: false});
    }, [context, state.index, state.saved?.agreement?.id]);
    const back = () => {
      if (!current() || context.busy || context.selecting || context.prompt) return;
      Keyboard?.dismiss?.();
      const finish = () => {
        if (!current() || context.busy || context.selecting) return;
        context.closed = true; onClose();
      };
      if (context.saved) return finish();
      if (state.index > 0 && !context.uncertain) return update({index: state.index - 1, errors: {}, message: ''});
      if (!model.isDirty() && !context.uncertain) return finish();
      const prompt = {}; context.prompt = prompt;
      const settle = discard => {
        if (!current() || context.prompt !== prompt) return;
        context.prompt = null; if (discard) finish();
      };
      Alert.alert('Leave this document?', 'Unsaved entries will be cleared. Any saved document and its recovery reference are kept.',
        [{text: 'Keep editing', style: 'cancel', onPress: () => settle(false)},
          {text: 'Leave', style: 'destructive', onPress: () => settle(true)}], {cancelable: false});
    };
    useEffect(() => {const listener = BackHandler?.addEventListener('hardwareBackPress', () => {back(); return true;}); return () => listener?.remove();}, [context, state.index]);
    if (!current()) return null;
    if (model.formCode === 'TREC-62-0' && !DateInput) throw TypeError('The native delivery date picker is required.');
    const steps = model.getSteps(), step = steps[state.index], locked = state.busy || state.uncertain || context.selecting;
    const button = (label, action, disabled = false, extra = {}) => {
      const choice = ['radio','checkbox'].includes(extra.accessibilityRole), checked = extra.accessibilityState?.checked;
      const {style: extraStyle, ...extraProps} = extra;
      return h(Pressable, {accessibilityRole: 'button', accessibilityLabel: label,
        disabled, accessibilityState: {disabled, busy: state.busy}, style: {...styles.button, backgroundColor: choice && !checked ? colors.card : colors.accent, opacity: disabled ? 0.5 : 1, ...extraStyle},
        onPress: () => {if (current() && !context.busy && !disabled) return action();}, ...extraProps}, h(Text, {style: {...styles.label, color: choice && !checked ? colors.ink : colors.accentText}}, choice && checked ? '✓ ' + label : label));
    };
    const change = (name, value) => {if (!current() || context.busy || context.prompt || context.uncertain || context.saved) return; model.set(name, value); update({errors: {}, message: ''});};
    const accept = (result, fresh = false) => {
      const row = result?.agreement;
      if (!row || row.userId !== userId || row.formCode !== model.formCode || !uuid(row.id)
          || !Array.isArray(row.clientNames) || row.clientNames.length < 1 || row.clientNames.length > (['TXR-1905','TXR-1948','TXR-1917','TXR-1954','TXR-1953','TXR-1919','TXR-1914','TREC-39-11'].includes(model.formCode) ? 4 : 2) || row.clientNames.some(name => typeof name !== 'string' || !name.trim() || [...name].length > 180)
          || typeof row.sourceRevision !== 'string' || !row.sourceRevision.trim()
          || fresh && (row.sourceId !== sourceId || row.sourceRevision !== sourceRevision)
          || !(uuid(result.requestId) || result.requestId === null && ['saved_agreement', 'saved_delivery'].includes(result.kind))) throw Error('Saved identity unavailable');
      context.saved = true; context.uncertain = false;
      update({saved: result, uncertain: false, errors: {}, message: row.documentId || row.deliveryReserved ? 'This saved document has an existing signing request. No new request was sent.' : (typeof savedMessage === 'function' ? savedMessage(result) : savedMessage) || (editingSavedAgreement?'Document changes saved. Review the updated PDF before requesting signatures.':'Document draft saved. Review its PDF with your package before requesting signatures.')});
    };
    const save = async () => {
      if (!current() || context.busy || context.prompt || context.uncertain || context.saved || context.selecting) return;
      Keyboard?.dismiss?.();
      let answers;
      try {answers = model.collect();} catch (failure) {const invalid = failure.validation; update({index: Math.max(0, steps.findIndex(step => step.id === invalid?.stepId)), errors: invalid?.errors || {}, message: 'Complete the highlighted entries.'}); return;}
      context.busy = true; update({busy: true, message: '', errors: {}});
      try {const result = await onSave(answers); if (current()) accept(result, true);}
      catch (failure) {if (current()) {context.uncertain = !invalidCodes.includes(failure?.code);
        update({uncertain: context.uncertain, message: failure?.customerSafe ? failure.message : 'The document save could not be confirmed. Your entries are kept. Check the saved document before saving again.'});}}
      finally {context.busy = false; update({busy: false});}
    };
    const recover = async () => {
      if (!current() || context.busy || context.prompt) return; context.busy = true; update({busy: true, message: ''});
      try {const result = await onRecover(); if (!current()) return;
        if (['none', 'not_found'].includes(result?.kind)) {context.uncertain = false; update({uncertain: false, message: 'No saved document was found. Review your entries and retry with the same save reference.'});}
        else accept(result);
      } catch (_) {if (current()) {context.uncertain = true; update({uncertain: true, message: 'The saved document could not be checked. Keep this reference and check again.'});}}
      finally {context.busy = false; update({busy: false});}
    };
    const open = async () => {if (!current() || context.busy || context.prompt || !state.saved || typeof onSaved !== 'function') return;
      context.busy = true; update({busy: true, message: ''}); try {await onSaved(state.saved);}
      catch (_) {update({message: 'The saved document could not open. It remains saved; try again.'});}
      finally {context.busy = false; update({busy: false});}};
    const compact = field => compactChoices && field.options?.length <= 4 && field.options.every(option => option.label.length <= 24);
    const renderField = field => {const fieldLocked=locked||field.disabled===true;return h(View, {key: field.name, style: {gap: 8}}, h(Text, {style: styles.text}, field.label),
      field.type === 'checkbox' ? button(field.value ? 'Selected' : 'Not selected', () => change(field.name, !field.value), fieldLocked,
        {accessibilityRole: 'checkbox', accessibilityLabel: field.label, accessibilityState: {checked: field.value, disabled: fieldLocked}})
        : field.options ? h(View, {accessibilityRole: 'radiogroup', style: {gap: 8, ...(compact(field) ? {flexDirection: 'row', flexWrap: 'wrap'} : {})}}, ...field.options.filter(option => allowBlankChoice || option.value !== '').map(option => button(option.value === '' && allowBlankChoice ? 'Leave blank' : option.label, () => change(field.name, option.value), fieldLocked,
          {key: option.value, ...(compact(field) ? {style: {flexGrow: 1, flexBasis: '45%'}} : {}), accessibilityRole: 'radio', accessibilityLabel: `${field.label}: ${option.value === '' && allowBlankChoice ? 'Leave blank' : option.label}`, accessibilityState: {checked: field.value === option.value, disabled: fieldLocked}})))
          : field.type === 'date' ? h(DateInput, {label: field.label, value: field.value, contextKey: context, disabled: fieldLocked, onChange: value => change(field.name, value)})
          : field.name === 'propertyAddress' ? h(AddressInput, {fieldId: field.name, contextKey: context, value: field.value, lookup: addressLookup || offline, disabled: state.busy || state.uncertain || field.disabled===true,
            onChangeText: value => change(field.name, value), onSelecting: value => {if (current() && typeof value === 'boolean') {context.selecting = value; update({});}},
            onSelectAddress: selection => {if (!current() || context.busy || context.prompt || context.saved || context.uncertain) return; try {model.setAddressSelection(selection); context.selecting = false; update({errors: {}, message: ''});}
              catch (_) {context.selecting = false; update({errors: {propertyAddress: 'Review the complete property address. It was not changed.'}});}},
            inputProps: {accessibilityLabel: field.label, placeholder: field.placeholder, placeholderTextColor: colors.muted, maxLength: field.maxLength ? field.maxLength * 2 : undefined, style: styles.input}})
            : h(TextInput, {accessibilityLabel: field.label, value: field.value, onChangeText: value => change(field.name, value), editable: !fieldLocked, keyboardType: field.type==='email'?'email-address':field.inputMode==='decimal'?'decimal-pad':field.inputMode==='numeric'?'number-pad':'default',
              maxLength: field.maxLength ? field.maxLength * 2 : undefined, multiline: field.type === 'textarea', autoCorrect: false, autoCapitalize: 'sentences',
              placeholder: field.placeholder, placeholderTextColor: colors.muted, style: styles.input}),
      field.help ? h(Text, {style: styles.muted}, field.help) : null,
      state.errors[field.name] ? h(Text, {accessibilityLiveRegion: 'polite', style: styles.error}, state.errors[field.name]) : null);};
    const next = () => {if (!current() || context.busy || context.prompt || context.uncertain || context.selecting) return;
      Keyboard?.dismiss?.();
      const errors = model.validate(step.id); update(Object.keys(errors).length ? {errors, message: 'Complete the highlighted entries.'} : {index: state.index + 1, errors: {}, message: ''});};
    return h(SafeAreaView, {style: styles.screen}, h(ScrollView, {ref: scroll, style: {flex: 1}, contentContainerStyle: styles.content, keyboardShouldPersistTaps: 'handled'},
      h(Text, {accessibilityRole: 'header', style: styles.title}, model.title), h(Text, {style: styles.muted}, `${model.formCode} · Form revision: ${state.saved?.agreement.sourceRevision || sourceRevision}`),
      state.saved ? h(View, {style: styles.card}, h(Text, {style: styles.text}, 'Saved document'),
        ...state.saved.agreement.clientNames.map((name, index) => h(Text, {key: index, selectable: true, style: styles.text}, name)))
        : h(View, {style: {gap: 12}}, h(Text, {style: styles.muted}, `Step ${state.index + 1} of ${steps.length}`), h(Text, {accessibilityRole: 'header', style: styles.title}, step.title), step.help ? h(Text, {style: styles.text}, step.help) : null,
          state.index === 0 ? h(Text, {style: styles.text}, model.introduction) : null,
          step.id === 'review' ? h(View, {style: {gap: 12}}, ...steps.filter(step => step.id !== 'review' && (!omitEmptyReview || step.fields.some(field => field.type === 'checkbox' || field.value !== ''))).map(step => h(View, {key: step.id, style: styles.card}, h(Text, {style: styles.text}, step.title),
            ...step.fields.filter(field => (!field.choiceValue || field.value === true) && (!omitEmptyReview || field.type === 'checkbox' || field.value !== '')).map(field => h(Text, {key: field.name, selectable: true, style: styles.text}, field.choiceValue ? field.label : `${field.label.replace(/[.:?]\s*$/, '')}: ${field.type === 'checkbox' ? field.value ? 'Yes' : 'No' : field.options?.find(option => option.value === field.value)?.label || field.value || 'Not provided'}`)))))
            : step.fields.map(renderField)),
      state.busy ? h(ActivityIndicator, {accessibilityLabel: 'Checking document', color: colors.accent}) : null),
      h(View, {style: {padding: 16, borderTopWidth: 1, borderColor: colors.line, gap: 8}},
        state.message ? h(Text, {accessibilityLiveRegion: 'polite', style: state.uncertain || Object.keys(state.errors).length ? styles.error : styles.text}, state.message) : null,
        state.saved ? typeof onSaved === 'function' ? button(savedActionLabel, open, state.busy) : null
          : button(step.id === 'review' ? editingSavedAgreement?'Save document changes':prepareLabel : 'Continue', step.id === 'review' ? save : next, locked),
        state.uncertain ? button('Check saved document', recover, state.busy) : null,
        button(state.saved || state.index === 0 ? 'Back to your workspace' : 'Back', back, state.busy || context.selecting)));
  };
}
