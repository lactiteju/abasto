import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ApiRequestError } from '@/lib/api/client';
import { mmkvStorage } from '@/lib/storage';
import { classifyFailure, type SendOutcome } from '../lib/mark-queue';
import type { QueuedSale } from '../lib/sale';
import { sendSale } from './rider-api';

type QueueState = {
  /** Sales waiting for signal, oldest first. Persisted: they survive a restart. */
  queue: QueuedSale[];
  /** Messages of sales the server refused (dropped from the queue). */
  rejected: string[];
  add: (sale: QueuedSale) => void;
  dismissRejected: () => void;
  reset: () => void;
};

export const useSaleQueue = create<QueueState>()(persist(
  set => ({
    queue: [],
    rejected: [],
    add: sale => set(state => ({ queue: state.queue.some(entry => entry.saleId === sale.saleId) ? state.queue : [...state.queue, sale] })),
    dismissRejected: () => set(state => ({ rejected: state.rejected.slice(1) })),
    reset: () => set({ queue: [], rejected: [] }),
  }),
  { name: 'rider-sale-queue', storage: createJSONStorage(() => mmkvStorage), partialize: state => ({ queue: state.queue }) },
));

async function send(sale: QueuedSale): Promise<{ outcome: SendOutcome; message?: string }> {
  try {
    await sendSale(sale.request);
    return { outcome: 'sent' };
  } catch (failure) {
    if (!(failure instanceof ApiRequestError)) return { outcome: 'retry' };
    return { outcome: classifyFailure(failure.code, failure.status), message: failure.message };
  }
}

let flushing: Promise<number> | null = null;

/** Sends queued sales in order; stops at the first retry, drops refused ones with a message. Resolves to how many were confirmed. */
export function flushSaleQueue(): Promise<number> {
  // The reset hangs on the promise itself: an empty queue finishes synchronously, and a `finally` inside would run before this assignment and leave a settled promise stuck here.
  flushing ??= (async () => {
    let confirmed = 0;
    for (;;) {
      const sale = useSaleQueue.getState().queue[0];
      if (!sale) break;
      const { outcome, message } = await send(sale);
      if (outcome === 'retry') break;
      useSaleQueue.setState(state => ({
        queue: state.queue.filter(entry => entry.saleId !== sale.saleId),
        rejected: outcome === 'rejected' ? [...state.rejected, `Una venta a ${sale.customerName} no se aceptó: ${message ?? 'el almacén la rechazó.'}`] : state.rejected,
      }));
      if (outcome === 'sent') confirmed += 1;
    }
    return confirmed;
  })().finally(() => { flushing = null; });
  return flushing;
}
