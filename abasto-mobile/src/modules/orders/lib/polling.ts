import type { StoreOrder } from '@abasto/store-contracts';

/** How often the orders list refreshes by itself: only while an order is open. */
export function ordersPollInterval(orders: StoreOrder[] | undefined): number | false {
  const open = (orders ?? []).filter(order => order.status === 'Reservado');
  if (open.length === 0) return false;
  return open.some(order => order.delivery?.status === 'En camino') ? 30_000 : 60_000;
}
