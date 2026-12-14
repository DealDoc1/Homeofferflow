export const PRIVACY_POLICY_URL = 'https://www.homeofferflow.com/privacy.html';

export async function openPrivacyPolicy(linking) {
  if (!linking || typeof linking.openURL !== 'function') {
    throw new Error('A browser link opener is required to view the Privacy Policy.');
  }
  await linking.openURL(PRIVACY_POLICY_URL);
}
