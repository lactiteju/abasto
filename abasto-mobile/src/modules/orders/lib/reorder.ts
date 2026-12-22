import type { StoreOrder } from '@abasto/store-contracts';

export type ReorderLine = { presentationId: string; quantity: number };

/** Quantity per presentation of a past order. Lines without an id (older cache or server) are left out. */
export function reorderLines(lines: StoreOrder['lines']): ReorderLine[] {
  const quantities = new Map<string, number>();
  for (const line of lines) {
    const id = line.presentationId ?? null;
    if (id) quantities.set(id, (quantities.get(id) ?? 0) + line.quantity);
  }
  return [...quantities].map(([presentationId, quantity]) => ({ presentationId, quantity }));
}

/** "Volver a pedir" is offered for closed orders of a warehouse the customer still has. */
export const canReorder = (order: StoreOrder, warehouses: { id: string }[]) =>
  order.status !== 'Reservado' &&
  warehouses.some(warehouse => warehouse.id === order.warehouseId) &&
  reorderLines(order.lines).length > 0;
