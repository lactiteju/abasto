import { useState } from 'react';
import { mmkv } from '@/lib/storage';

export type NavApp = 'google' | 'waze';

const key = 'rider-nav-app';

const read = (): NavApp | null => {
  const stored = mmkv.getString(key);
  return stored === 'google' || stored === 'waze' ? stored : null;
};

/** The maps app the rider picked the first time. */
export function useNavApp() {
  const [app, setApp] = useState(read);
  const remember = (next: NavApp) => {
    mmkv.set(key, next);
    setApp(next);
  };
  return { app, remember };
}
