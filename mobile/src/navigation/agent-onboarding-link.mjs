export const AGENT_ONBOARDING_DISPLAY_URL = 'https://www.homeofferflow.com/agents';
export const AGENT_ONBOARDING_URL = `${AGENT_ONBOARDING_DISPLAY_URL}?utm_source=homeofferflow_mobile&utm_medium=native_app#transaction-start`;

export async function openAgentOnboarding(linking) {
  if (typeof linking?.openURL !== 'function') {
    throw new TypeError('A platform URL opener is required.');
  }
  await linking.openURL(AGENT_ONBOARDING_URL);
}
