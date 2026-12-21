import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { flushSaleQueue, useSaleQueue } from '../services/sale-queue';

const RETRY_MS = 20_000;

/** Sends queued sales when signal returns, when the app comes back, and on a timer while any wait. */
export function useSaleSync() {
  const queryClient = useQueryClient();
  const waiting = useSaleQueue(state => state.queue.length);

  const flush = useCallback(async () => {
    const confirmed = await flushSaleQueue();
    if (confirmed) await Promise.all([queryClient.invalidateQueries({ queryKey: ['rider', 'load'] }), queryClient.invalidateQueries({ queryKey: ['rider', 'sales'] })]);
  }, [queryClient]);

  useEffect(() => {
    void flush();
    const unsubscribeNet = NetInfo.addEventListener(state => { if (state.isConnected) void flush(); });
    const appState = AppState.addEventListener('change', next => { if (next === 'active') void flush(); });
    return () => { unsubscribeNet(); appState.remove(); };
  }, [flush]);

  useEffect(() => {
    if (!waiting) return;
    void flush();
    const timer = setInterval(() => void flush(), RETRY_MS);
    return () => clearInterval(timer);
  }, [waiting, flush]);

  return { flush };
}
