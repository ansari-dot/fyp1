import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * ReWearX Mobile API Configuration
 * Dynamically resolves the development machine's local IP address
 * so physical iPhones/Android devices running Expo Go can communicate with the backend.
 */
const getDefaultApiUrl = () => {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  // When running via Expo Go or metro bundler, extract host IP from debugger host
  const hostUri = Constants.expoConfig?.hostUri || (Constants as any)?.manifest?.debuggerHost;
  if (hostUri) {
    const ip = hostUri.split(':')[0];
    if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
      return `http://${ip}:4000/api/v1`;
    }
  }

  // Android emulator uses 10.0.2.2 to access host machine localhost
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000/api/v1';
  }

  // Web browser runs on the same host machine
  if (Platform.OS === 'web') {
    return 'http://localhost:4000/api/v1';
  }

  // Fallback to active LAN IP for physical device Wi-Fi connection
  return 'http://192.168.1.22:4000/api/v1';
};

export const API_BASE_URL = getDefaultApiUrl();

