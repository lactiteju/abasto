import { orderSchema, ordersSchema, type StoreOrder } from '@abasto/store-contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import { useSession } from '@/modules/auth/hooks/use-session';

export const ordersKey = ['orders'] as const;

/** `GET orders`: the customer's reservations, newest first. */
export function useOrders() {
  const { isSignedIn } = useSession();
  return useQuery({ queryKey: ordersKey, queryFn: () => apiRequest('orders', ordersSchema), enabled: isSignedIn });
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

/** Reservations still waiting to be picked up. */
export function useActiveOrders() {
  const { data } = useOrders();
  return (data ?? []).filter(order => order.status === 'Reservado');
}
