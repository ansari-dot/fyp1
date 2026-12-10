import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from './apiConfig';
import {
  ApiHttpError,
  ApiRequestOptions,
  createApiClient,
  LEGACY_ASYNC_STORAGE_TOKEN_KEYS,
  TOKEN_STORAGE_KEYS,
  TokenStorage,
  UnauthorizedHandler,
} from './apiCore';

export { ApiHttpError, createApiClient, TOKEN_STORAGE_KEYS };
export type { ApiRequestOptions, TokenStorage, UnauthorizedHandler };

// In-memory fallback strictly for web where hardware SecureStore is unavailable.
// Native iOS/Android always persist tokens inside SecureStore (Keychain / Keystore).
const webMemoryStore = new Map<string, string>();
let warnedWebStorage = false;

const nativeTokenStorage: TokenStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return webMemoryStore.get(key) ?? null;
    }
    return SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (!warnedWebStorage && __DEV__) {
        warnedWebStorage = true;
        console.warn('[apiClient] Web fallback uses memory-only token storage (SecureStore unavailable on web).');
      }
      webMemoryStore.set(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  },

  async deleteItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      webMemoryStore.delete(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};

export async function purgeLegacyAsyncStorageTokens(): Promise<void> {
  await AsyncStorage.multiRemove([...LEGACY_ASYNC_STORAGE_TOKEN_KEYS]);
}

export const apiClient = createApiClient({
  baseUrl: API_BASE_URL,
  storage: nativeTokenStorage,
  onLegacyPurge: purgeLegacyAsyncStorageTokens,
});

export const getAccessToken = apiClient.getAccessToken;
export const getRefreshToken = apiClient.getRefreshToken;
export const setTokens = apiClient.setTokens;
export const clearTokens = apiClient.clearTokens;
export const setUnauthorizedHandler = apiClient.setUnauthorizedHandler;
export const refreshAccessToken = apiClient.refreshAccessToken;
