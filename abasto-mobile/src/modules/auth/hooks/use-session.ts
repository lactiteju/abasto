import { authClient } from '@/lib/auth-client';
import { clearQueryCache } from '@/lib/query-client';
import { unregisterPushDevice } from '@/modules/notifications/hooks/use-push-device';
import { clearStoredRole } from '@/modules/rider/hooks/use-rider-role';
import { useMarkQueue } from '@/modules/rider/services/mark-queue';
import { useCartStore } from '@/shared/cart-store';

export function useSession() {
  const { data, isPending } = authClient.useSession();
  return { isSignedIn: !!data?.session, isPending };
}

/** Ends the session and forgets everything cached for this customer or rider. */
export async function signOut() {
  await unregisterPushDevice();
  await authClient.signOut();
  useCartStore.getState().reset();
  useMarkQueue.getState().reset();
  clearStoredRole();
  clearQueryCache();
}
