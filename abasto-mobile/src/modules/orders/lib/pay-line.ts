import type { StoreOrder } from '@abasto/store-contracts';
import { money } from '@/shared/presentations';

/** What an open order still has to pay, and the change for the cash the customer announced. */
export function payLine(order: StoreOrder): { pay: string; change: string | null } | null {
  if (order.status !== 'Reservado') return null;
  const change = (order.delivery?.cashTenderedCents ?? 0) - order.totalCents;
  return {
    pay: `Pagas ${money(order.totalCents)} en efectivo al ${order.delivery ? 'recibir' : 'recoger'}`,
    change: change > 0 ? `Cambio: ${money(change)}` : null,
  };
}
