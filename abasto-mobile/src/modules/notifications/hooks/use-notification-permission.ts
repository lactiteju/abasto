import { useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { getPushPermission, type PushPermission } from '@/lib/push';
import { registerPushDevice } from './use-push-device';

/** This phone's notification permission, re-read when the app returns from the system settings. */
export function useNotificationPermission() {
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const last = useRef<PushPermission | null>(null);

  useEffect(() => {
    let active = true;
    const read = async () => {
      const next = await getPushPermission();
      if (!active) return;
      // Allowed from the system settings: this phone still has to be registered.
      if (next === 'granted' && last.current !== null && last.current !== 'granted') void registerPushDevice();
      last.current = next;
      setPermission(next);
    };
    void read();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void read(); });
    return () => { active = false; subscription.remove(); };
  }, []);

  async function enable() {
    if (permission === 'blocked') return void Linking.openSettings().catch(() => {});
    await registerPushDevice();
    const next = await getPushPermission();
    last.current = next;
    setPermission(next);
  }

  return { permission, enable };
}
