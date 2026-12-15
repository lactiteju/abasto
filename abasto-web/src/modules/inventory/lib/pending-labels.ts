import type { PendingType, PurchaseStatus } from '#/modules/inventory/db/schema'

export const pendingTypeLabels: Record<PendingType, string> = {
  damaged: 'Dañado o caducado',
  missing: 'Faltante',
  replaced: 'Repuesto',
  written_off: 'Descontado del pago',
  discounted: 'Descontado en un pedido',
  returned: 'Devuelto al proveedor',
  reopened: 'Reabierto',
  scrapped: 'Merma',
  credit: 'Descuento a favor',
}

/** Order statuses in the filter of "Por recibir". */
export const orderFilters: ReadonlyArray<PurchaseStatus | 'Todos'> = [
  'Pedido',
  'Recibido',
  'Cancelado',
  'Todos',
]

/** Label of each status in the filter of «Por recibir». */
export const orderFilterLabels: Record<PurchaseStatus | 'Todos', string> = {
  Pedido: 'Por recibir',
  Recibido: 'Recibidos',
  Cancelado: 'Cancelados',
  Todos: 'Todos',
}

/** Received orders by reception date, «Todos» by creation date, newest first. */
export function sortOrdersForFilter<
  T extends { status: string; receivedAt: Date | null; createdAt: Date },
>(orders: ReadonlyArray<T>, filter: PurchaseStatus | 'Todos'): Array<T> {
  const shown = orders.filter(
    (order) => filter === 'Todos' || order.status === filter,
  )
  if (filter === 'Recibido') {
    return shown.sort(
      (a, b) => (b.receivedAt?.getTime() ?? 0) - (a.receivedAt?.getTime() ?? 0),
    )
  }
  // The tab loads waiting, received and cancelled in groups: interleave them.
  return filter === 'Todos'
    ? shown.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    : shown
}
