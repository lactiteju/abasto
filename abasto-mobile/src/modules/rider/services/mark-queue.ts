import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ApiRequestError } from '@/lib/api/client';
import { mmkvStorage } from '@/lib/storage';
import { classifyFailure, enqueue, type QueuedMark, type SendOutcome } from '../lib/mark-queue';
import { sendPointVisit, sendStopMark } from './rider-api';

type QueueState = {
  /** Marks waiting for signal, oldest first. Persisted: they survive a restart. */
  queue: QueuedMark[];
  /** Messages of marks the server refused (they are dropped from the queue). */
  rejected: string[];
  add: (mark: QueuedMark) => void;
  dismissRejected: () => void;
  reset: () => void;
};

export const useMarkQueue = create<QueueState>()(persist(
  set => ({
    queue: [],
    rejected: [],
    add: mark => set(state => ({ queue: enqueue(state.queue, mark) })),
    dismissRejected: () => set({ rejected: [] }),
    reset: () => set({ queue: [], rejected: [] }),
  }),
  { name: 'rider-mark-queue', storage: createJSONStorage(() => mmkvStorage), partialize: state => ({ queue: state.queue }) },
));

async function send(mark: QueuedMark): Promise<{ outcome: SendOutcome; message?: string }> {
  try {
    if (mark.kind === 'stop') await sendStopMark(mark.targetId, mark.request as Parameters<typeof sendStopMark>[1]);
    else await sendPointVisit(mark.targetId, mark.request as Parameters<typeof sendPointVisit>[1]);
    return { outcome: 'sent' };
  } catch (failure) {
    if (!(failure instanceof ApiRequestError)) return { outcome: 'retry' };
    return { outcome: classifyFailure(failure.code, failure.status), message: failure.message };
  }
}

let flushing: Promise<number> | null = null;

/**
 * Sends the queued marks in order. Stops at the first one that needs a retry
 * (no signal, server error) so order is kept; refused marks are dropped with a
 * message. Resolves to how many marks were confirmed.
 */
export function flushMarkQueue(): Promise<number> {
  // The reset hangs on the promise itself: an empty queue finishes synchronously, and a `finally` inside would run before this assignment and leave a settled promise stuck here.
  flushing ??= (async () => {
    let confirmed = 0;
    for (;;) {
      const mark = useMarkQueue.getState().queue[0];
      if (!mark) break;
      const { outcome, message } = await send(mark);
      if (outcome === 'retry') break;
      useMarkQueue.setState(state => ({
        queue: state.queue.filter(entry => entry.markId !== mark.markId),
        rejected: outcome === 'rejected' ? [...state.rejected, message ?? 'El almacén no aceptó una marca.'] : state.rejected,
      }));
      if (outcome === 'sent') confirmed += 1;
    }
    return confirmed;
  })().finally(() => { flushing = null; });
  return flushing;
}
