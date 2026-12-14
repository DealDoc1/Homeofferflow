import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import { createNativeAuthClient } from './create-native-auth-client.mjs';
import { AUTH_REDIRECT_SCHEME } from './auth-redirect.mjs';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error('Add the HomeOfferFlow Supabase URL and publishable key to mobile/.env.');
}

export { AUTH_REDIRECT_SCHEME } from './auth-redirect.mjs';
export const supabase = createNativeAuthClient({
  supabaseUrl,
  publishableKey: supabasePublishableKey,
  secureStore: SecureStore,
  createClient,
  secureOptions: {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  }
});

export function createAuthRedirectUrl() {
  return Linking.createURL('auth/callback', { scheme: AUTH_REDIRECT_SCHEME });
}

if (Platform.OS !== 'web') {
  if (AppState.currentState === 'active') supabase.auth.startAutoRefresh();
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
