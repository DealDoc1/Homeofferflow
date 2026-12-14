export const ACCOUNT_PROFILE_WEB_URL = 'https://www.homeofferflow.com/?pwa_action=account_profile';

export async function openAccountProfile(linking) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  await linking.openURL(ACCOUNT_PROFILE_WEB_URL);
}
