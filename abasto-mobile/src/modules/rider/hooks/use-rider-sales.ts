import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { withPending } from '../lib/sale';
import { useSaleQueue } from '../services/sale-queue';
import { fetchRiderCustomers, fetchRiderLoad, fetchRiderSales } from '../services/rider-api';

/** The load with queued sales already taken off, so the steppers never promise what is gone. */
export function useRiderLoad(enabled: boolean) {
  const query = useQuery({ queryKey: ['rider', 'load'], queryFn: fetchRiderLoad, enabled, staleTime: 15_000, networkMode: 'offlineFirst' });
  const queue = useSaleQueue(state => state.queue);
  const items = useMemo(() => withPending(query.data?.items ?? [], queue), [query.data, queue]);
  return { query, items };
}

export function useRiderSales(enabled: boolean) {
  return useQuery({ queryKey: ['rider', 'sales'], queryFn: fetchRiderSales, enabled, staleTime: 10_000, networkMode: 'offlineFirst' });
}

export function useRiderCustomers(q: string, enabled: boolean) {
  return useQuery({ queryKey: ['rider', 'customers', q.trim().toLowerCase()], queryFn: () => fetchRiderCustomers(q.trim()), enabled, staleTime: 60_000, networkMode: 'offlineFirst' });
}
