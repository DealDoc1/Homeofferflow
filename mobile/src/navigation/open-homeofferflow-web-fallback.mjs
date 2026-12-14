import { AGENT_ONBOARDING_URL } from './agent-onboarding-link.mjs';

export const HOME_OFFER_FLOW_WEB_URL = AGENT_ONBOARDING_URL;

export async function openHomeOfferFlowWebFallback(openURL) {
  if (typeof openURL !== 'function') return false;
  try {
    await openURL(HOME_OFFER_FLOW_WEB_URL);
    return true;
  } catch {
    return false;
  }
}
