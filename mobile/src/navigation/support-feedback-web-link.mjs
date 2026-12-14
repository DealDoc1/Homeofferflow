export const SUPPORT_FEEDBACK_WEB_URL = 'https://www.homeofferflow.com/?pwa_action=feedback';
export const SUPPORT_FEEDBACK_FALLBACK_MESSAGE = 'Open www.homeofferflow.com/?pwa_action=feedback in your browser, then sign in with your agent email.';

export async function openSupportFeedback(linking) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  await linking.openURL(SUPPORT_FEEDBACK_WEB_URL);
}
