import { orderSchema, ordersSchema, type StoreOrder } from '@abasto/store-contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import { useSession } from '@/modules/auth/hooks/use-session';
import { ordersPollInterval } from '../lib/polling';

export const ordersKey = ['orders'] as const;

/** `GET orders`: the customer's orders, newest first; refreshes by itself while one is open. */
export function useOrders() {
  const { isSignedIn } = useSession();
  return useQuery({
    queryKey: ordersKey,
    queryFn: () => apiRequest('orders', ordersSchema),
    enabled: isSignedIn,
    refetchInterval: query => ordersPollInterval(query.state.data),
    // Coming back to the app refreshes even data younger than staleTime.
    refetchOnWindowFocus: 'always',
  });
}

/** `POST orders/:id/cancel`; the returned order replaces the cached one. */
export function useCancelOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => apiRequest(`orders/${encodeURIComponent(orderId)}/cancel`, orderSchema, { method: 'POST' }),
    onSuccess: order => {
      queryClient.setQueryData<StoreOrder[]>(ordersKey, current => current?.map(item => (item.id === order.id ? order : item)));
      void queryClient.invalidateQueries({ queryKey: ordersKey });
      void queryClient.invalidateQueries({ queryKey: ['catalog'] });
    },
  });
}

/** Orders still waiting to be picked up or delivered. */
export function useActiveOrders() {
  const { data } = useOrders();
  return (data ?? []).filter(order => order.status === 'Reservado');
}
