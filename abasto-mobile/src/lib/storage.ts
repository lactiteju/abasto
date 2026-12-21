import { createMMKV } from 'react-native-mmkv';

/** Single MMKV instance for query cache and persisted stores. */
export const mmkv = createMMKV({ id: 'abasto' });

/** String storage shape shared by zustand `persist` and the TanStack Query persister. */
export const mmkvStorage = {
  getItem: (name: string): string | null => mmkv.getString(name) ?? null,
  setItem: (name: string, value: string): void => mmkv.set(name, value),
  removeItem: (name: string): void => { mmkv.remove(name); },
};
