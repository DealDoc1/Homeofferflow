import { createNativeAddressInput } from '../interview/address-input.mjs';
import { createWebOfferRules } from '../interview/web-offer-rules.generated.mjs';
const {
  _googleAddressParts
} = createWebOfferRules({});
const offline = Object.freeze({
  available: async () => false,
  suggest: async () => [],
  details: async () => {
    throw Error('Unavailable');
  },
  createSessionToken: () => {
    throw Error('Unavailable');
  }
});
export function validatedGoogleAddressParts(selection) {
  if (typeof selection?.formattedAddress !== 'string' || !selection.formattedAddress || selection.formattedAddress.length > 1200 || !Array.isArray(selection.components) || selection.components.length > 50 || selection.components.some(part => typeof part?.long_name !== 'string' || part.long_name.length > 500 || typeof part.short_name !== 'string' || part.short_name.length > 500 || !Array.isArray(part.types) || part.types.some(type => typeof type !== 'string'))) throw Error('Choose a valid client address.');
  return _googleAddressParts(selection.components);
}
export function clientAddressSelection(selection) {
  const {street, city, state, zip} = validatedGoogleAddressParts(selection);
  const result = {
    street: street || selection.formattedAddress,
    cityStateZip: [city, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  };
  if (result.street.length > 300 || result.cityStateZip.length > 180) throw Error('Review the complete client address.');
  return result;
}
export function createNativeClientAddress({
  React,
  View,
  Text,
  TextInput,
  Pressable,
  colors,
  AddressInput
}) {
  const Base = AddressInput || createNativeAddressInput({
      React,
      View,
      Text,
      TextInput,
      Pressable,
      colors
    }),
    h = React.createElement,
    {
      useRef,
      useEffect
    } = React;
  return function NativeClientAddress({
    label,
    value,
    onChange,
    onResolved,
    disabled = false,
    contextKey,
    lookup
  }) {
    const ref = useRef(null),
      latest = useRef(null);
    latest.current = {
      disabled,
      onChange,
      onResolved,
      lookup
    };
    if (!ref.current || ref.current.key !== contextKey) {
      if (ref.current) ref.current.active = false;
      ref.current = {
        key: contextKey,
        active: true
      };
    }
    const context = ref.current,
      current = () => context.active && ref.current === context && !latest.current.disabled && (latest.current.lookup?.isCurrent?.() ?? true);
    useEffect(() => {
      context.active = true;
      return () => {
        context.active = false;
      };
    }, [context]);
    return h(Base, {
      fieldId: 'clientAddress',
      contextKey,
      value,
      lookup: lookup || offline,
      disabled,
      onChangeText: text => {
        if (current()) latest.current.onChange(text);
      },
      onSelectAddress: selection => {
        if (current()) latest.current.onResolved(clientAddressSelection(selection));
      },
      inputProps: {
        accessibilityLabel: label,
        maxLength: 300,
        placeholder: 'Street address',
        placeholderTextColor: colors.muted,
        style: {
          minHeight: 48,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 8,
          padding: 12,
          color: colors.ink,
          backgroundColor: colors.card,
          fontSize: 16
        }
      }
    });
  };
}
