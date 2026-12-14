export const ACCOUNT_DELETION_SUPPORT_EMAIL = 'support@homeofferflow.com';

export function buildAccountDeletionRequestUrl(accountEmail) {
  const email = typeof accountEmail === 'string' && accountEmail.trim()
    ? accountEmail.trim()
    : 'Enter the email address associated with your HomeOfferFlow account.';
  const subject = 'Privacy Request';
  const body = [
    'I am requesting deletion of my HomeOfferFlow account and associated personal data.',
    '',
    `HomeOfferFlow account email: ${email}`,
    '',
    'Please let me know if you need any additional information to verify or process this request.'
  ].join('\n');
  return `mailto:${ACCOUNT_DELETION_SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export async function openAccountDeletionRequest(linking, accountEmail) {
  if (!linking || typeof linking.openURL !== 'function') {
    throw new Error('An email link opener is required to request account deletion.');
  }
  await linking.openURL(buildAccountDeletionRequestUrl(accountEmail));
}
