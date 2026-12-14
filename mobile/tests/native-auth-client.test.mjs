import assert from 'node:assert/strict';
import test from 'node:test';
import { createNativeAuthClient, NATIVE_AUTH_STORAGE_NAMESPACE } from '../src/auth/create-native-auth-client.mjs';

function secureStoreRecorder() {
  const values = new Map();
  const options = [];
  return {
    values,
    options,
    async getItemAsync(key, secureOptions) {
      options.push(secureOptions);
      return values.get(key) ?? null;
    },
    async setItemAsync(key, value, secureOptions) {
      options.push(secureOptions);
      values.set(key, value);
    },
    async deleteItemAsync(key, secureOptions) {
      options.push(secureOptions);
      values.delete(key);
    }
  };
}

test('native Supabase client persists and clears auth through secure session storage', async () => {
  const secureStore = secureStoreRecorder();
  const secureOptions = { keychainAccessible: 'device-only' };
  let configuration;
  const expectedClient = { auth: {} };
  const client = createNativeAuthClient({
    supabaseUrl: 'https://project.supabase.co',
    publishableKey: 'public-key',
    secureStore,
    secureOptions,
    createClient(...args) {
      configuration = args;
      return expectedClient;
    }
  });

  assert.equal(client, expectedClient);
  assert.equal(configuration[0], 'https://project.supabase.co');
  assert.equal(configuration[1], 'public-key');
  assert.deepEqual({ ...configuration[2].auth, storage: undefined }, {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
    storage: undefined
  });
  const { storage } = configuration[2].auth;
  assert.ok(storage);

  await storage.setItem('auth-token', JSON.stringify({ access_token: 'access', refresh_token: 'refresh' }));
  assert.match([...secureStore.values.keys()].join('\n'), new RegExp(`^${NATIVE_AUTH_STORAGE_NAMESPACE}\\.auth-token\\.manifest$`, 'm'));
  assert.equal(JSON.parse(await storage.getItem('auth-token')).refresh_token, 'refresh');
  await storage.removeItem('auth-token');
  assert.equal(await storage.getItem('auth-token'), null);
  assert.ok(secureStore.options.every((option) => option === secureOptions));
});

test('native Supabase client fails closed when required credentials are missing', () => {
  const secureStore = secureStoreRecorder();
  assert.throws(() => createNativeAuthClient({
    supabaseUrl: '', publishableKey: 'public-key', secureStore, createClient() {}
  }), /Supabase URL and publishable key/);
  assert.throws(() => createNativeAuthClient({
    supabaseUrl: 'https://project.supabase.co', publishableKey: '', secureStore, createClient() {}
  }), /Supabase URL and publishable key/);
});
