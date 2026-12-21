import { useQuery } from '@tanstack/react-query';
import { mmkv } from '@/lib/storage';
import { fetchRiderMe } from '../services/rider-api';

const roleKey = 'abasto-role';

/** Last role seen on this phone, so a rider who opens the app offline still lands in the rider view. */
export const readStoredRole = (): 'rider' | 'customer' | null => {
  const stored = mmkv.getString(roleKey);
  return stored === 'rider' || stored === 'customer' ? stored : null;
};

export const clearStoredRole = () => mmkv.remove(roleKey);

/** `rider/me` plus remembering the answer; used by the hook and by the login right after signing in. */
export async function resolveRiderRole() {
  const me = await fetchRiderMe();
  mmkv.set(roleKey, me ? 'rider' : 'customer');
  return me;
}

/**
 * Tells the profile of the signed-in user: `rider/me` answers 200 for a rider
 * and 401 for a customer. A transport failure keeps the last known role.
 */
export function useRiderRole(signedIn: boolean) {
  const query = useQuery({
    queryKey: ['rider', 'me'],
    enabled: signedIn,
    staleTime: 10 * 60_000,
    queryFn: resolveRiderRole,
  });
  const stored = readStoredRole();
  const role = query.data !== undefined ? (query.data ? 'rider' : 'customer') : stored;
  return { role, rider: query.data ?? null, isPending: signedIn && role === null && query.isPending };
}
