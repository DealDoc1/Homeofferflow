export const IABS_MANAGEMENT_WEB_URL = 'https://www.homeofferflow.com/?pwa_action=iabs_management';

export async function openIabsManagement(linking) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  await linking.openURL(IABS_MANAGEMENT_WEB_URL);
}
