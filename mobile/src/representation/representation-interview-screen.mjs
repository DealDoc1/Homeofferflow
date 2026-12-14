import {representationValidationFeedback} from './representation-validation-feedback.mjs';
export function createRepresentationInterviewScreen({
  React,
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  BackHandler,
  Alert,
  DateInput,
  AddressInput,
  colors
}) {
  if (!DateInput || !AddressInput || !Alert?.alert) throw new TypeError('Native date/address inputs and leave confirmation are required.');
  const h = React.createElement,
    {
      useState,
      useRef,
      useEffect
    } = React;
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const styles = {
    screen: {
      flex: 1,
      backgroundColor: colors.paper
    },
    content: {
      padding: 20
    },
    title: {
      fontSize: 24,
      fontWeight: '700',
      color: colors.ink,
      marginBottom: 16
    },
    text: {
      fontSize: 16,
      lineHeight: 24,
      color: colors.ink,
      marginBottom: 10
    },
    hint: {
      fontSize: 14,
      lineHeight: 21,
      color: colors.muted,
      marginBottom: 10
    },
    error: {
      fontSize: 16,
      lineHeight: 24,
      color: colors.red,
      marginBottom: 12
    },
    field: {
      marginBottom: 18
    },
    input: {
      minHeight: 48,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 8,
      padding: 12,
      color: colors.ink,
      backgroundColor: colors.card,
      fontSize: 16
    },
    button: {
      minHeight: 48,
      padding: 14,
      marginTop: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.card
    },
    selected: {
      borderColor: colors.accent,
      backgroundColor: colors.paleAccent
    },
    label: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.ink
    }
  };
  return function RepresentationInterviewScreen({
    model,
    userId,
    sourceId,
    sourceRevision = '',
    addressLookup,
    isCurrent,
    onSave,
    onRecover,
    onRefreshDocuments,
    onSaved,
    savedActionLabel = 'Review saved agreement',
    onClose
  }) {
    if (typeof isCurrent !== 'function' || !uuid.test(sourceId || '')) throw new TypeError('An owned context and approved source are required.');
    const owned = uuid.test(userId || '') && model.userId === userId;
    const initialStep = () => owned && isCurrent() ? model.getSteps()[0].id : 'closed';
    const ref = useRef(null);
    if (!ref.current || ref.current.model !== model || ref.current.sourceId !== sourceId || ref.current.userId !== userId) {
      if (ref.current) {ref.current.active = false; ref.current.prompt = null;}
      ref.current = {
        model,
        userId,
        sourceId,
        active: true,
        closed: false,
        prompt: null,
        uncertain: false,
        busy: false,
        saved: false
      };
    }
    const context = ref.current,
      current = () => context.active && !context.closed && ref.current === context && owned && isCurrent();
    const [snapshot, setSnapshot] = useState(() => ({
      model,
      sourceId,
      stepId: initialStep(),
      errors: {},
      message: '',
      busy: false,
      saved: null,
      uncertain: false
    }));
    const state = snapshot.model === model && snapshot.sourceId === sourceId ? snapshot : {
      model,
      sourceId,
      stepId: initialStep(),
      errors: {},
      message: '',
      busy: false,
      saved: null,
      uncertain: false
    };
    const steps = current() ? model.getSteps() : [{
        id: 'closed',
        title: '',
        fields: []
      }],
      step = steps.find(step => step.id === state.stepId) || steps[0],
      index = steps.indexOf(step);
    const update = change => {
      if (current()) setSnapshot(old => ({
        ...old,
        ...change,
        model,
        sourceId
      }));
    };
    const back = () => {
      if (!current() || context.busy || context.prompt) return;
      const finish = () => {
        if (!current() || context.busy) return;
        context.closed = true; onClose();
      };
      if (context.saved) return finish();
      if (index === 0 || context.uncertain) {
        if (!context.uncertain && !model.isDirty()) return finish();
        const prompt = {}; context.prompt = prompt;
        const settle = discard => {
          if (!current() || context.prompt !== prompt) return;
          context.prompt = null; if (discard) finish();
        };
        Alert.alert('Leave this agreement?', context.uncertain
          ? 'The save is unconfirmed. Unsaved entries will be cleared. Its recovery reference is kept; check the saved agreement before starting another.'
          : 'Unsaved entries will be cleared. Any saved agreement and its recovery reference are kept.',
          [{text: 'Keep editing', style: 'cancel', onPress: () => settle(false)},
            {text: 'Leave agreement', style: 'destructive', onPress: () => settle(true)}], {cancelable: false});
        return;
      }
      update({
        stepId: steps[index - 1].id,
        errors: {},
        message: ''
      });
    };
    useEffect(() => {
      context.active = true;
      const listener = BackHandler?.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => {
        context.active = false;
        context.prompt = null;
        listener?.remove();
      };
    }, [context, step.id, onClose]);
    const change = (name, value) => {
      if (!current() || context.busy || context.prompt || context.saved) return;
      model.set(name, value);
      update({
        errors: {},
        message: ''
      });
    };
    const addressResolved = value => {
      if (!current() || context.busy || context.prompt || context.saved || typeof value?.street !== 'string' || typeof value.cityStateZip !== 'string') return;
      model.set('clientAddress', value.street);
      model.set('clientCityStateZip', value.cityStateZip);
      update({
        errors: {},
        message: ''
      });
    };
    const next = () => {
      if (!current() || context.busy || context.saved) return;
      const errors = model.validate(step.id);
      if (Object.keys(errors).length) update({
        errors,
        message: 'Complete the highlighted entries.'
      });else update({
        stepId: steps[index + 1].id,
        errors: {},
        message: ''
      });
    };
    const refreshDocuments = async () => {
      if (!current() || context.busy || context.saved || typeof onRefreshDocuments !== 'function') return;
      context.busy = true; update({busy:true,message:'Refreshing document availability…'});
      try {
        await onRefreshDocuments();
        if (current()) update({busy:false,errors:model.validate('documents'),message:'Document availability refreshed. Your selections and other entries are still here.'});
      } catch {
        if (current()) update({busy:false,message:'Document availability could not be refreshed. Your selections are still here; try again.'});
      } finally {context.busy = false;}
    };
    const confirmed = result => {
      const agreement = result?.agreement;
      if (!uuid.test(agreement?.id || '') || agreement.userId !== userId || agreement.formCode !== model.formCode || agreement.sourceId !== sourceId || typeof agreement.status !== 'string' || !agreement.status || typeof agreement.version !== 'string' || !agreement.version) throw Error('Save unconfirmed.');
      context.saved = true;
      context.uncertain = false;
      update({
        busy: false,
        saved: result,
        uncertain: false,
        message: agreement.status === 'draft' && !agreement.documentId ? 'Agreement draft saved. Review the completed PDF before sending for signature.' : 'Your saved agreement is available. Open it to review its current signing status.'
      });
    };
    const save = async () => {
      if (!current() || context.busy || context.saved) return;
      const invalid = model.validateAll();
      if (invalid) {
        update({
          ...invalid,
          message: 'Complete the highlighted entries.'
        });
        return;
      }
      context.busy = true;
      update({
        busy: true,
        message: ''
      });
      try {
        const result = await onSave(model.collect());
        if (current()) confirmed(result);
      } catch (error) {
        if (!current()) return;
        context.uncertain = true;
        const feedback = ['representation_validation','representation_packet_unavailable','representation_packet_source_changed'].includes(error?.code) && error?.customerSafe === true ? representationValidationFeedback(error.validationKey) : null;
        const target = feedback && model.getSteps().find(item => item.id === feedback.stepId);
        if (current()) update({
          ...(target ? {stepId: target.id, errors: Object.fromEntries(target.fields.filter(field => feedback.fields.includes(field.name)).map(field => [field.name, feedback.message]))} : {}),
          busy: false,
          uncertain: true,
          message: feedback ? feedback.message + ' Your entries are still here.' : error?.customerSafe === true ? error.message : 'The save could not be confirmed. Your entries are still here. Check the saved agreement before starting another.'
        });
      } finally {
        context.busy = false;
      }
    };
    const recover = async () => {
      if (!current() || context.busy || context.saved) return;
      context.busy = true;
      update({
        busy: true,
        message: ''
      });
      try {
        const result = await onRecover();
        if (!current()) return;
        if (result?.kind === 'saved_agreement') confirmed(result);else if (result?.kind === 'not_found') update({
          busy: false,
          message: 'No saved agreement was found. Retry this save to reuse the same request.'
        });else throw Error('Recovery unconfirmed.');
      } catch {
        if (current()) update({
          busy: false,
          message: 'The saved agreement could not be checked. Keep these entries and try again.'
        });
      } finally {
        context.busy = false;
      }
    };
    const openSaved = async () => {
      if (!current() || context.busy) return;
      context.busy = true;
      update({
        busy: true
      });
      try {
        await onSaved(state.saved);
      } catch {
        if (current()) update({
          busy: false,
          message: 'Your agreement is saved, but it could not be opened. Try again.'
        });
      } finally {
        context.busy = false;
        if (current()) update({
          busy: false
        });
      }
    };
    const button = (label, action, props = {}) => h(Pressable, {
      accessibilityRole: 'button',
      accessibilityLabel: label,
      accessibilityState: {
        disabled: state.busy
      },
      disabled: state.busy,
      onPress: () => {if (current() && !context.busy && !context.prompt) return action();},
      style: styles.button,
      ...props
    }, h(Text, {
      style: styles.label
    }, label));
    const renderField = field => h(View, {
      key: field.name,
      style: styles.field
    }, h(Text, {
      style: styles.text
    }, field.label), field.type === 'checkbox' ? button(field.value ? 'Selected' : 'Not selected', () => {
      if (field.disabled || !current() || context.busy) return;
      const latest = model.getFields().find(item => item.name === field.name);
      if (!latest || latest.value !== field.value || field.choiceContext && latest.choiceContext !== field.choiceContext) return;
      try {change(field.name,!field.value);} catch {update({message:'Refresh document availability before choosing this document.'});}
    }, {accessibilityRole:'checkbox',accessibilityLabel:field.label,accessibilityState:{checked:field.value===true,disabled:state.busy||field.disabled===true},disabled:state.busy||field.disabled===true}) : field.options ? h(View, {
      accessibilityRole: 'radiogroup'
    }, ...field.options.map(option => button(option.label, () => change(field.name, option.value), {
      key: option.value,
      accessibilityRole: 'radio',
      accessibilityLabel: `${field.label}: ${option.label}`,
      accessibilityState: {
        checked: field.value === option.value,
        disabled: state.busy
      },
      style: [styles.button, field.value === option.value && styles.selected]
    }))) : field.type === 'date' ? h(DateInput, {
      label: field.label,
      value: field.value,
      onChange: value => change(field.name, value),
      disabled: state.busy,
      required: field.required,
      contextKey: context
    }) : field.name === 'clientAddress' ? h(AddressInput, {
      label: field.label,
      value: field.value,
      onChange: value => change(field.name, value),
      onResolved: addressResolved,
      contextKey: context,
      lookup: addressLookup,
      disabled: state.busy
    }) : h(TextInput, {
      accessibilityLabel: field.label,
      value: field.value,
      onChangeText: value => change(field.name, value),
      editable: !state.busy,
      maxLength: field.maxLength || undefined,
      placeholder: field.placeholder,
      placeholderTextColor: colors.muted,
      multiline: field.type === 'textarea',
      keyboardType: field.type === 'email' ? 'email-address' : field.type === 'tel' ? 'phone-pad' : field.inputMode === 'decimal' ? 'decimal-pad' : field.inputMode === 'numeric' ? 'number-pad' : 'default',
      autoCapitalize: field.type === 'email' ? 'none' : 'sentences',
      style: styles.input
    }), field.help ? h(Text, {
      style: styles.hint
    }, field.help) : null, state.errors[field.name] ? h(Text, {
      accessibilityRole: 'alert',
      style: styles.error
    }, state.errors[field.name]) : null);
    if (!current()) return null;
    return h(SafeAreaView, {
      style: styles.screen
    }, h(ScrollView, {
      contentContainerStyle: styles.content,
      keyboardShouldPersistTaps: 'handled'
    }, h(Text, {
      accessibilityRole: 'header',
      style: styles.title
    }, model.title), sourceRevision ? h(Text, {
      style: styles.hint
    }, `Form revision: ${sourceRevision}`) : null, state.saved ? h(View, null, h(Text, {
      accessibilityLiveRegion: 'polite',
      style: styles.text
    }, state.message), typeof onSaved === 'function' ? button(savedActionLabel, openSaved) : null) : h(View, null, h(Text, {
      style: styles.hint
    }, `Step ${index + 1} of ${steps.length}`), h(Text, {
      accessibilityRole: 'header',
      style: styles.title
    }, step.title), ...(['services', 'review'].includes(step.id) ? model.getNotices().map((notice, i) => h(Text, {
      key: i,
      style: styles.hint
    }, notice)) : []), step.id === 'review' ? h(View, null, h(Text, {
      style: styles.text
    }, 'Review these draft entries with your client. You will review the completed PDF before signing or sending.'), ...model.getFields().map(field => h(View, {
      key: field.name,
      style: styles.field
    }, h(Text, {
      style: styles.hint
    }, field.label), h(Text, {
      selectable: true,
      style: styles.text
    }, field.type === 'checkbox' ? (field.value ? 'Yes' : 'No') : field.options?.find(option => option.value === field.value)?.label || field.value || 'Not provided')))) : step.fields.map(renderField), step.id === 'documents' && typeof onRefreshDocuments === 'function' ? button('Refresh document availability',refreshDocuments,state.busy ? {disabled:true} : {}) : null, state.message ? h(Text, {
      accessibilityLiveRegion: 'polite',
      style: styles.text
    }, state.message) : null, step.id === 'review' ? button(state.busy ? 'Saving agreement…' : 'Save agreement draft', save) : button('Continue', next), state.uncertain && typeof onRecover === 'function' ? button('Check saved agreement', recover) : null), button(state.saved || index === 0 ? 'Back to your workspace' : 'Back', back)));
  };
}
