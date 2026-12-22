import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ApiRequestError } from '@/lib/api/client';
import { mmkvStorage } from '@/lib/storage';
import { classifyFailure, enqueue, isHeld, refusedMessage, releaseHolds, releaseMarks, undoMark, type QueuedMark, type SendOutcome } from '../lib/mark-queue';
import type { RefusedMark } from '../lib/notice';
import { sendPointVisit, sendStopMark } from './rider-api';

type QueueState = {
  /** Marks waiting for signal, oldest first. Persisted: they survive a restart. */
  queue: QueuedMark[];
  /** Marks the server refused (they are dropped from the queue). */
  rejected: RefusedMark[];
  add: (mark: QueuedMark) => void;
  undo: (markId: string) => void;
  /** Closes every undo window. */
  release: () => void;
  /** Closes the undo window of these marks. */
  releaseMarks: (ids: readonly string[]) => void;
  dismissRejected: (id: string) => void;
  reset: () => void;
};

export const useMarkQueue = create<QueueState>()(persist(
  set => ({
    queue: [],
    rejected: [],
    add: mark => set(state => ({ queue: enqueue(state.queue, mark) })),
    undo: markId => set(state => ({ queue: undoMark(state.queue, markId, Date.now()) })),
    release: () => set(state => ({ queue: releaseHolds(state.queue) })),
    releaseMarks: ids => set(state => ({ queue: releaseMarks(state.queue, ids) })),
    dismissRejected: id => set(state => ({ rejected: state.rejected.filter(entry => entry.id !== id) })),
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
 * Sends the queued marks in order. Stops at the first one still inside its undo
 * window or that needs a retry (no signal, server error) so order is kept;
 * refused marks are dropped with a message. `onConfirmed` runs before a
 * confirmed mark leaves the queue. Resolves to how many marks left the queue.
 */
export function flushMarkQueue(onConfirmed?: (mark: QueuedMark) => Promise<void>): Promise<number> {
  // The reset hangs on the promise itself: an empty queue finishes synchronously, and a `finally` inside would run before this assignment and leave a settled promise stuck here.
  flushing ??= (async () => {
    let settled = 0;
    for (;;) {
      const mark = useMarkQueue.getState().queue[0];
      if (!mark || isHeld(mark, Date.now())) break;
      // Sending starts: from here on there is no undo, whatever the clock does.
      if (mark.sendAfter !== undefined) useMarkQueue.setState(state => ({ queue: state.queue.map(entry => (entry.markId === mark.markId ? releaseHolds([entry])[0]! : entry)) }));
      const { outcome, message } = await send(mark);
      if (outcome === 'retry') break;
      if (outcome === 'sent') await onConfirmed?.(mark).catch(() => {});
      useMarkQueue.setState(state => ({
        queue: state.queue.filter(entry => entry.markId !== mark.markId),
        rejected: outcome === 'rejected' ? [...state.rejected, { id: mark.markId, message: refusedMessage(mark, message) }] : state.rejected,
      }));
      settled += 1;
    }
    return settled;
  })().finally(() => { flushing = null; });
  return flushing;
}
