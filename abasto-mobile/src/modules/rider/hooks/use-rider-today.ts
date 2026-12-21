import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { applyPending, buildOuting, type Outing } from '../lib/outing';
import { toPendingMarks } from '../lib/mark-queue';
import { useMarkQueue } from '../services/mark-queue';
import { fetchRiderToday } from '../services/rider-api';

const EMPTY: Outing = { paths: [], items: [], warehouse: null, active: false };

/**
 * Today's outing with the queued marks already applied. The response is kept in
 * the persisted query cache, so the screen still opens without signal.
 */
export function useRiderToday() {
  const query = useQuery({ queryKey: ['rider', 'today'], queryFn: fetchRiderToday, refetchInterval: 60_000, staleTime: 15_000, networkMode: 'offlineFirst' });
  const queue = useMarkQueue(state => state.queue);
  const outing = useMemo(() => (query.data ? applyPending(buildOuting(query.data), toPendingMarks(queue)) : EMPTY), [query.data, queue]);
  return { query, outing, pendingCount: queue.length };
}
