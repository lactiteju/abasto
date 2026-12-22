import { authClient } from '@/lib/auth-client';
import { clearQueryCache } from '@/lib/query-client';
import { unregisterPushDevice } from '@/modules/notifications/hooks/use-push-device';
import { clearStoredRole } from '@/modules/rider/hooks/use-rider-role';
import { endRiderSession } from '@/modules/rider/services/end-session';
import { useCartStore } from '@/shared/cart-store';

export function useSession() {
  const { data, isPending } = authClient.useSession();
  return { isSignedIn: !!data?.session, isPending };
}

/** Ends the session and forgets everything cached for this customer or rider. */
export async function signOut() {
  await unregisterPushDevice();
  try {
    await authClient.signOut();
  } finally {
    // Without signal the local session ends and then this throws: the next account must still find nothing.
    useCartStore.getState().reset();
    await endRiderSession();
    clearStoredRole();
    clearQueryCache();
  }
}
