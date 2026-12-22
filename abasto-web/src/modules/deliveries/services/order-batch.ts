/** Shared checks and locks of the actions staff apply to several delivery orders at once. */
import { and, asc, eq, inArray } from 'drizzle-orm'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import { maxOrdersPerAssignment } from '#/modules/deliveries/services/delivery-assignment'
import { requireDeliveryEnabled } from '#/modules/deliveries/services/delivery-settings'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { orders } from '#/modules/orders/db/schema'
import { lockWarehouseStock } from '#/modules/orders/services/expiry'
import { isUuid } from '#/modules/riders/lib/quantities'

const missing = () =>
  new AppError('not_found', 'No encontramos alguno de los pedidos.')

/** Authorizes the warehouse and returns the order ids without duplicates. */
export async function openOrderBatch(
  actor: Actor,
  input: { warehouseId: string; orderIds: ReadonlyArray<string> },
): Promise<string[]> {
  if (!isUuid(input.warehouseId)) {
    throw new AppError('not_found', 'No encontramos ese almacén.')
  }
  authorize(actor, 'warehouse.operate', input.warehouseId)
  await requireDeliveryEnabled()
  const orderIds = [...new Set(input.orderIds)]
  if (!orderIds.length) {
    throw new AppError('invalid', 'Elige al menos un pedido.')
  }
  if (orderIds.length > maxOrdersPerAssignment) {
    throw new AppError('invalid', 'Son demasiados pedidos a la vez.')
  }
  if (orderIds.some((id) => !isUuid(id))) throw missing()
  return orderIds
}

/**
 * Locks the orders of the warehouse and their delivery rows for the rest of
 * the transaction, in the same sequence as a single order change.
 */
export async function lockOrderBatch(
  tx: Tx,
  warehouseId: string,
  orderIds: string[],
) {
  await lockWarehouseStock(tx, warehouseId)
  const found = await tx
    .select()
    .from(orders)
    .where(
      and(eq(orders.warehouseId, warehouseId), inArray(orders.id, orderIds)),
    )
    .orderBy(asc(orders.id))
    .for('update')
  if (found.length !== orderIds.length) throw missing()
  const deliveries = await tx
    .select({
      orderId: orderDeliveries.orderId,
      status: orderDeliveries.status,
    })
    .from(orderDeliveries)
    .where(inArray(orderDeliveries.orderId, orderIds))
    .orderBy(asc(orderDeliveries.orderId))
    .for('update')
  const byOrder = new Map(deliveries.map((row) => [row.orderId, row]))
  return found.map((order) => ({ order, delivery: byOrder.get(order.id) }))
}
