import { focusManager, QueryCache, QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { AppState, Platform } from 'react-native';
import { authClient } from '@/lib/auth-client';
import { isUnauthorized } from '@/lib/api/client';
import { mmkv, mmkvStorage } from '@/lib/storage';

const DAY = 24 * 60 * 60 * 1000;
export const persistMaxAge = DAY;

// React Native has no window focus: follow AppState, so intervals pause in background and
// stale queries refresh on return. The web keeps TanStack's default.
if (Platform.OS !== 'web') {
  focusManager.setEventListener(setFocused => {
    const subscription = AppState.addEventListener('change', state => setFocused(state === 'active'));
    return () => subscription.remove();
  });
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    // The server no longer knows this session: drop the local one so the router sends the user to /login.
    onError: error => { if (isUnauthorized(error)) void authClient.signOut(); },
  }),
  defaultOptions: {
    // gcTime must outlive the persisted cache's maxAge or restored queries are collected at once.
    queries: { staleTime: 30_000, gcTime: persistMaxAge, retry: (count, error) => !isUnauthorized(error) && count < 2 },
  },
});

export const queryPersister = createAsyncStoragePersister({
  storage: mmkvStorage,
  key: 'abasto-query-cache',
  throttleTime: 1000,
});

/** Forget everything cached for the signed-in customer (sign out). */
export function clearQueryCache() {
  queryClient.clear();
  mmkv.remove('abasto-query-cache');
}
