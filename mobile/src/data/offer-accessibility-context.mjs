const MAX_BUYER_LABEL_LENGTH = 48;
const MAX_PROPERTY_LABEL_LENGTH = 80;

function compactText(value, limit) {
  const name = String(value || '').replace(/\s+/g, ' ').trim();
  if (!name) return '';
  const characters = Array.from(name);
  if (characters.length <= limit) return name;
  return `${characters.slice(0, limit - 1).join('')}…`;
}

export function describeOfferForAccessibility(offer, propertyAddress) {
  const address = compactText(propertyAddress, MAX_PROPERTY_LABEL_LENGTH) || 'this property';
  const buyers = [offer?.buyer_name, offer?.buyer2_name]
    .map(value => compactText(value, MAX_BUYER_LABEL_LENGTH)).filter(Boolean);
  return buyers.length ? `${address} for ${buyers.join(' and ')}` : address;
}
