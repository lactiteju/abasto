import { okSchema } from '@abasto/store-contracts';
import { useEffect } from 'react';
import { apiRequest } from '@/lib/api/client';
import { getPushToken } from '@/lib/push';
import { mmkv } from '@/lib/storage';

const storedKey = 'push-token';

/** Asks for permission if needed and attaches this phone's token to the signed-in customer. */
export async function registerPushDevice(isCancelled: () => boolean = () => false) {
  const push = await getPushToken({ ask: true });
  if (!push || isCancelled()) return;
  try {
    await apiRequest('devices', okSchema, { method: 'POST', body: push });
    mmkv.set(storedKey, push.token);
  } catch {
    // Offline or signed out meanwhile: it is retried on the next launch.
  }
}

/** Registers this phone after login. */
export function usePushDevice(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void registerPushDevice(() => cancelled);
    return () => { cancelled = true; };
  }, [enabled]);
}

/** Sign out: tells the server to stop pushing to this phone. Never blocks signing out. */
export async function unregisterPushDevice() {
  const token = mmkv.getString(storedKey);
  if (!token) return;
  mmkv.remove(storedKey);
  try {
    await apiRequest(`devices/${encodeURIComponent(token)}`, okSchema, { method: 'DELETE' });
  } catch {
    // Best effort.
  }
}
