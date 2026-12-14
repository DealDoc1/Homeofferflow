// Exact public parser messages only. Never display arbitrary server diagnostics
// or infer that a previous request was not saved from a later validation error.
const feedback = new Map();
function add(key, message, stepId, fields) {
  feedback.set(key, {key, message, stepId, fields});
}
add('client_count', 'Add one or two client names.', 'clients', ['clientOne']);
add('duplicate_client', 'Each client must be listed only once.', 'clients', ['clientTwo']);
add('date_format', 'Use YYYY-MM-DD for both term dates.', 'terms', ['termStart', 'termEnd']);
add('date_calendar', 'Use valid calendar dates for both term dates.', 'terms', ['termStart', 'termEnd']);
add('date_order', 'Term end date cannot be before the term start date.', 'terms', ['termEnd']);
add('services', 'Choose Full Services or Showing Services.', 'services', ['serviceLevel']);
add('showing_fee', 'Showing Services requires the execution fee.', 'services', ['showingFee']);
add('intermediary', 'Choose whether intermediary is authorized.', 'signers', ['intermediary']);
for (const code of ['1507', '1501']) add(`signer_${code}`, `Choose whether the broker or associate will sign the TXR-${code} agreement.`, 'signers', ['signerPlan']);
add('compensation', 'Choose at least one broker-approved purchase or lease compensation term.', 'compensation', ['purchasePercentage', 'purchaseFlatFee', 'leaseOneMonthPercentage', 'leaseTotalRentsPercentage', 'leaseFlatFee']);
add('client_email', 'Client email must be valid.', 'clients', ['clientEmail']);
add('retainer_treatment', 'Choose how the broker-approved retainer is treated.', 'compensation', ['retainerTreatment']);
add('protection_days', 'Protection period days must be a whole number from 1 to 9999.', 'compensation', ['protectionDays']);
add('packet_notice_changed', 'The General Information source changed. Refresh its availability and select it again.', 'documents', ['includeInformationNotice']);
add('packet_notice_client', 'The General Information source changed. Refresh document availability and select it again.', 'documents', ['includeInformationNotice']);
add('packet_unavailable', 'Packet document selection is not available yet. Your choices are still here.', 'documents', ['includeInformationNotice','includeAgentIabs']);
add('packet_iabs_changed', 'Your saved IABS changed after this draft was prepared. Reopen the draft to include the current copy.', 'documents', ['includeAgentIabs']);
add('packet_iabs_missing', 'Upload your brokerage-approved IABS under My IABS before adding it to this package.', 'documents', ['includeAgentIabs']);
add('packet_iabs_incomplete', 'Your saved IABS profile record is incomplete. Open My IABS and upload it again.', 'documents', ['includeAgentIabs']);
for (const [field, label, step] of [
  ['purchaseFlatFee', 'Purchase flat fee', 'compensation'],
  ['leaseFlatFee', 'Lease flat fee', 'compensation'],
  ['retainerAmount', 'Retainer', 'compensation'],
  ['showingFee', 'Showing Services execution fee', 'services']
]) add(`money_${field}`, `${label} must be a dollar amount with no more than two decimals.`, step, [field]);
for (const [field, label] of [
  ['purchasePercentage', 'Purchase compensation'],
  ['leaseOneMonthPercentage', 'Lease one-month-rent compensation'],
  ['leaseTotalRentsPercentage', 'Lease total-rents compensation']
]) {
  add(`percentage_${field}`, `${label} must be a percentage.`, 'compensation', [field]);
  add(`percentage_max_${field}`, `${label} cannot be greater than 100%.`, 'compensation', [field]);
}
for (const [field, label, step] of [
  ['clientOne', 'Each client name', 'clients'], ['marketArea', 'Market area', 'terms'],
  ['termStart', 'Term start date', 'terms'], ['termEnd', 'Term end date', 'terms'],
  ['clientAddress', 'Client address', 'clients'], ['clientCityStateZip', 'Client city, state, and ZIP', 'clients'],
  ['clientPhone', 'Client phone', 'clients'], ['clientEmail', 'Client email', 'clients'],
  ['paymentCounty', 'Payment county', 'compensation']
]) for (const suffix of ['is required.', 'is too long.']) add(`text_${field}_${suffix}`, `${label} ${suffix}`, step, field === 'clientOne' ? ['clientOne', 'clientTwo'] : [field]);

export function representationValidationFeedback(key) {
  const value = feedback.get(key);
  return value ? {...value, fields: [...value.fields]} : null;
}
export function representationValidationError(message) {
  if (typeof message !== 'string') return null;
  const value = [...feedback.values()].find(item => item.message === message);
  return value ? Object.assign(new Error(value.message), {
    code: 'representation_validation', customerSafe: true, validationKey: value.key
  }) : null;
}
