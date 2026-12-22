import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import type { RiderToday } from '@abasto/store-contracts';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { applyConfirmed } from '../lib/confirm-mark';
import type { QueuedMark } from '../lib/mark-queue';
import { createUndoClock } from '../lib/undo-clock';
import { flushMarkQueue, useMarkQueue } from '../services/mark-queue';

const RETRY_MS = 20_000;
const todayKey = ['rider', 'today'];

/** Sends queued marks when signal returns, when the app comes back, when an undo window ends, and on a timer while any wait. */
export function useMarkSync() {
  const queryClient = useQueryClient();
  const queue = useMarkQueue(state => state.queue);
  const waiting = queue.length;
  const [undoClock] = useState(createUndoClock);

  const flush = useCallback(async () => {
    const settled = await flushMarkQueue(async (mark: QueuedMark) => {
      // A fetch already in flight may carry the old state: cancel it before writing.
      await queryClient.cancelQueries({ queryKey: todayKey });
      queryClient.setQueryData<RiderToday>(todayKey, today => today && applyConfirmed(today, mark), { updatedAt: queryClient.getQueryState(todayKey)?.dataUpdatedAt });
    });
    if (settled) await queryClient.invalidateQueries({ queryKey: todayKey });
  }, [queryClient]);

  useEffect(() => {
    void flush();
    const unsubscribeNet = NetInfo.addEventListener(state => { if (state.isConnected) void flush(); });
    const appState = AppState.addEventListener('change', next => {
      if (next === 'background') useMarkQueue.getState().release();
      if (next !== 'inactive') void flush();
    });
    return () => { unsubscribeNet(); appState.remove(); };
  }, [flush]);

  useEffect(() => {
    const next = undoClock.next(queue, Date.now());
    if (!next) return;
    const timer = setTimeout(() => { useMarkQueue.getState().releaseMarks(next.ids); void flush(); }, next.delay);
    return () => clearTimeout(timer);
  }, [queue, flush, undoClock]);

  useEffect(() => {
    if (!waiting) return;
    void flush();
    const timer = setInterval(() => void flush(), RETRY_MS);
    return () => clearInterval(timer);
  }, [waiting, flush]);

  return { flush };
}
