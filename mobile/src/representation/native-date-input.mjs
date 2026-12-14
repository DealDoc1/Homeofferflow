import { parseCalendarDate, formatCalendarDate } from '../data/calendar-date.mjs';
export function createNativeDateInput({
  React,
  View,
  Text,
  Pressable,
  Modal,
  DateTimePicker,
  Platform,
  colors,
  now = () => new Date()
}) {
  if (!DateTimePicker || !Modal || !['ios', 'android'].includes(Platform?.OS)) throw new TypeError('Native iPhone/Android date picker components are required.');
  const h = React.createElement,
    {
      useState,
      useRef,
      useEffect
    } = React;
  let activeDialog = null;
  const styles = {
    button: {
      minHeight: 48,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 8,
      padding: 12,
      justifyContent: 'center',
      backgroundColor: colors.card
    },
    text: {
      fontSize: 16,
      color: colors.ink
    },
    overlay: {
      flex: 1,
      justifyContent: 'center',
      padding: 20,
      backgroundColor: '#000000aa'
    },
    sheet: {
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 20
    },
    title: {
      fontSize: 20,
      color: colors.ink,
      fontWeight: '700',
      marginBottom: 12
    },
    actions: {
      marginTop: 12,
      gap: 12
    }
  };
  return function NativeDateInput({
    label,
    value = '',
    onChange,
    disabled = false,
    contextKey
  }) {
    const ref = useRef(null),
      latest = useRef(null);
    latest.current = {
      value,
      onChange,
      disabled
    };
    if (!ref.current || ref.current.key !== contextKey) {
      if (ref.current) ref.current.active = false;
      ref.current = {
        key: contextKey,
        active: true,
        request: null
      };
    }
    const context = ref.current,
      current = request => context.active && ref.current === context && !latest.current.disabled && context.request === request;
    const [snapshot, setSnapshot] = useState(null);
    useEffect(() => {
      context.active = true;
      if (disabled) {
        context.request = null;
        setSnapshot(null);
      }
      return () => {
        context.active = false;
        if (activeDialog?.context === context) activeDialog = null;
        context.request = null;
      };
    }, [context, disabled, value]);
    const state = snapshot?.context === context && context.request === snapshot.request && snapshot.request.initial === value && !disabled ? snapshot : null;
    const close = request => {
      if (context.request !== request) return;
      context.request = null;
      if (activeDialog?.request === request) activeDialog = null;
      if (context.active && ref.current === context) setSnapshot(null);
    };
    const open = () => {
      if (!context.active || ref.current !== context || latest.current.disabled || context.request || activeDialog) return;
      const date = parseCalendarDate(latest.current.value) || parseCalendarDate(formatCalendarDate(now()));
      if (!date) return;
      const request = {
        date,
        initial: latest.current.value
      };
      context.request = request;
      activeDialog = {
        context,
        request
      };
      setSnapshot({
        context,
        request,
        date
      });
    };
    const changed = (request, date) => {
      if (!current(request) || latest.current.value !== request.initial || !formatCalendarDate(date)) return;
      if (Platform.OS === 'android') {
        latest.current.onChange(formatCalendarDate(date));
        close(request);
      } else {
        request.date = date;
        setSnapshot({
          context,
          request,
          date
        });
      }
    };
    const commit = request => {
      if (!current(request) || latest.current.value !== request.initial) return;
      latest.current.onChange(formatCalendarDate(request.date));
      close(request);
    };
    const button = (title, action) => h(Pressable, {
      accessibilityRole: 'button',
      accessibilityLabel: title,
      accessibilityState: {
        disabled
      },
      disabled,
      onPress: action,
      style: styles.button
    }, h(Text, {
      style: styles.text
    }, title));
    const picker = state ? h(DateTimePicker, {
      value: state.date,
      mode: 'date',
      display: Platform.OS === 'ios' ? 'spinner' : 'default',
      ...(Platform.OS === 'ios' ? {
        themeVariant: 'dark',
        textColor: colors.ink,
        accentColor: colors.accent
      } : {}),
      onValueChange: (event, date) => changed(state.request, date),
      onDismiss: () => close(state.request),
      ...(Platform.OS === 'android' ? {
        onError: () => close(state.request)
      } : {})
    }) : null;
    const dialog = Platform.OS === 'ios' && state ? h(Modal, {
      transparent: true,
      visible: true,
      animationType: 'fade',
      onRequestClose: () => close(state.request)
    }, h(View, {
      style: styles.overlay
    }, h(View, {
      style: styles.sheet
    }, h(Text, {
      accessibilityRole: 'header',
      style: styles.title
    }, label), picker, h(View, {
      style: styles.actions
    }, button('Use selected date', () => commit(state.request)), button('Cancel date selection', () => close(state.request)))))) : Platform.OS === 'android' ? picker : null;
    return h(View, null, button(`${label}: ${value || 'Choose date'}`, open), value ? button(`Clear ${label.toLowerCase()}`, () => {
      if (context.active && ref.current === context && !latest.current.disabled && !context.request) latest.current.onChange('');
    }) : null, dialog);
  };
}
