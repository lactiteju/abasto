import type { StoreOrder } from '@abasto/store-contracts';

/** Longest delay `setTimeout` accepts; a longer one fires at once. */
const maxDelay = 2 ** 31 - 1;

/** Whether the order can still be cancelled at `now`; the server enforces it too. */
export const canCancel = (order: StoreOrder, now: number) =>
  order.status === 'Reservado' &&
  (!order.delivery || (order.delivery.status === 'Pendiente' && new Date(order.delivery.cancelableUntil).getTime() > now));

/** Cancel deadline to show: only deliveries that are still cancelable have one. */
export const cancelDeadline = (order: StoreOrder, now: number) =>
  order.delivery && canCancel(order, now) ? order.delivery.cancelableUntil : null;

/** Time to wait before the cancel window has to be judged again; null when nothing expires. */
export function cancelTimerDelay(order: StoreOrder, now: number): number | null {
  const deadline = cancelDeadline(order, now);
  return deadline === null ? null : Math.min(new Date(deadline).getTime() - now, maxDelay);
}
