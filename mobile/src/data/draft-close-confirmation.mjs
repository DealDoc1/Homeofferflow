import { parseOfferMoneyEntry } from '../shared/offer-money.cjs';

export function requestOfferDraftClose({
  Alert,
  onClose,
  onRefresh,
  busy,
  saved,
  saveUnconfirmed,
  initialBuyerName,
  buyerName,
  initialCoBuyerName,
  coBuyerName,
  initialOfferPrice,
  offerPrice
}) {
  if (busy) return 'busy';
  if (saved) {
    onClose();
    return 'closed';
  }

  if (saveUnconfirmed) {
    Alert.alert(
      'Check whether your draft saved',
      'This save may have completed. Refresh your offers before closing so you can check.',
      [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Close and refresh', onPress: () => { onClose(); onRefresh(); } }
      ]
    );
    return 'confirmation-required';
  }

  const initialPrice = String(initialOfferPrice ?? '').trim();
  const currentPrice = String(offerPrice ?? '').trim();
  const initialParsed = parseOfferMoneyEntry(initialPrice);
  const currentParsed = parseOfferMoneyEntry(currentPrice);
  const priceChanged = initialParsed.valid && currentParsed.valid
    ? initialParsed.empty !== currentParsed.empty || initialParsed.value !== currentParsed.value
    : initialPrice !== currentPrice;
  const changed = String(initialBuyerName || '').trim() !== String(buyerName || '').trim() ||
    String(initialCoBuyerName || '').trim() !== String(coBuyerName || '').trim() ||
    priceChanged;
  if (!changed) {
    onClose();
    return 'closed';
  }

  Alert.alert(
    'Discard unsaved changes?',
    'Your changes to this draft haven’t been saved.',
    [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard changes', style: 'destructive', onPress: onClose }
    ]
  );
  return 'confirmation-required';
}
