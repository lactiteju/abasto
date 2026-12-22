import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mmkvStorage } from '@/lib/storage';

type StartStore = {
  /** Run and assignment ids whose route was started on this phone. */
  ids: string[];
  remember: (ids: readonly string[]) => void;
  reset: () => void;
};

export const useStartStore = create<StartStore>()(persist(
  set => ({
    ids: [],
    // Ids added later to a started outing are remembered too, so it never asks again.
    remember: ids => set(state => (ids.every(id => state.ids.includes(id)) ? state : { ids: [...new Set([...state.ids, ...ids])].slice(-50) })),
    reset: () => set({ ids: [] }),
  }),
  { name: 'rider-started-outings', storage: createJSONStorage(() => mmkvStorage), partialize: state => ({ ids: state.ids }) },
));
