export const SIGN_IN_SUPPORT_URL = 'https://www.homeofferflow.com/support.html';
export const SIGN_IN_SUPPORT_FALLBACK_MESSAGE = 'Open www.homeofferflow.com/support.html in your browser for sign-in help.';

export async function openSignInSupport(linking) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  await linking.openURL(SIGN_IN_SUPPORT_URL);
}
