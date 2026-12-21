import { QueryCache, QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { authClient } from '@/lib/auth-client';
import { isUnauthorized } from '@/lib/api/client';
import { mmkv, mmkvStorage } from '@/lib/storage';

const DAY = 24 * 60 * 60 * 1000;
export const persistMaxAge = DAY;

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
