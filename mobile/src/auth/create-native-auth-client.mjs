import { createSecureSessionStorage } from './secure-session-storage.mjs';

export const NATIVE_AUTH_STORAGE_NAMESPACE = 'hof.agent.auth.v1';

export function createNativeAuthClient({
  supabaseUrl,
  publishableKey,
  secureStore,
  createClient,
  secureOptions = {}
}) {
  if (!supabaseUrl || !publishableKey) {
    throw new Error('Add the HomeOfferFlow Supabase URL and publishable key to mobile/.env.');
  }
  if (typeof createClient !== 'function') {
    throw new TypeError('A Supabase client factory is required.');
  }

  const storage = createSecureSessionStorage(secureStore, {
    namespace: NATIVE_AUTH_STORAGE_NAMESPACE,
    secureOptions
  });

  return createClient(supabaseUrl, publishableKey, {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce'
    }
  });
}
