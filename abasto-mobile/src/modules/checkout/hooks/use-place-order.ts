import { orderSchema, type PlaceOrderRequest, type StoreOrder } from '@abasto/store-contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import { ordersKey } from '@/modules/orders/hooks/use-orders';
import { useCartStore } from '@/shared/cart-store';

/** `POST orders`: reserves the cart; on success the cart of that warehouse is emptied. */
export function usePlaceOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: PlaceOrderRequest) => apiRequest('orders', orderSchema, { method: 'POST', body: request }),
    onSuccess: order => {
      queryClient.setQueryData<StoreOrder[]>(ordersKey, current => [order, ...(current ?? []).filter(item => item.id !== order.id)]);
      void queryClient.invalidateQueries({ queryKey: ordersKey });
      void queryClient.invalidateQueries({ queryKey: ['catalog'] });
      void queryClient.invalidateQueries({ queryKey: ['buy-again'] });
      useCartStore.getState().clearWarehouse(order.warehouseId);
    },
  });
}
