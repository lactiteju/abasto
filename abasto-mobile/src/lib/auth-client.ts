import { expoClient } from '@better-auth/expo/client';
import { usernameClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { API_URL } from '@/config/env';

/**
 * better-auth client. The web signs in by username. On native the session cookie
 * lives in expo-secure-store (the scheme comes from app.json); on Expo web the
 * browser keeps it, so requests must send credentials.
 */
export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [usernameClient(), expoClient({ storage: SecureStore, storagePrefix: 'abasto' })],
  ...(Platform.OS === 'web' ? { fetchOptions: { credentials: 'include' as const } } : {}),
});
