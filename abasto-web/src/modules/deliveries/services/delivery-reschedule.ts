/** Moves waiting delivery orders to another delivery day. */
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import type { Actor } from '#/modules/access/lib/policy'
import {
  deliveryPlanStops,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import { addDays } from '#/modules/deliveries/lib/delivery-date'
import { isDate } from '#/modules/deliveries/services/delivery-plans'
import {
  lockOrderBatch,
  openOrderBatch,
} from '#/modules/deliveries/services/order-batch'
import { businessDate } from '#/modules/orders/services/clock'

/**
 * Changes the delivery day of the orders, all or none: only open orders still
 * waiting for a rider, to today or later. «Listo» and the rider are kept.
 */
export async function moveOrdersToDay(
  actor: Actor,
  input: {
    warehouseId: string
    orderIds: ReadonlyArray<string>
    /** New delivery day, YYYY-MM-DD. */
    date: string
  },
): Promise<{ count: number; date: string }> {
  const orderIds = await openOrderBatch(actor, input)
  const { date } = input
  // addDays normalizes overflowing days (31 February), so it must round-trip.
  if (!isDate(date) || addDays(date, 0) !== date) {
    throw new AppError('invalid', 'Elige una fecha.')
  }
  if (date < businessDate()) {
    throw new AppError('invalid', 'Elige un día de hoy en adelante.')
  }
  await db.transaction(async (tx) => {
    const batch = await lockOrderBatch(tx, input.warehouseId, orderIds)
    for (const { order, delivery } of batch) {
      if (!delivery) {
        throw new AppError('conflict', 'Este pedido no es a domicilio.')
      }
      if (order.status !== 'Reservado' || delivery.status !== 'Pendiente') {
        throw new AppError(
          'conflict',
          'Algún pedido ya no está pendiente. Actualiza la lista.',
        )
      }
    }
    // A waiting order can only have a pending stop in a leftover draft plan of
    // its old day; it would block assigning the order on the new one.
    await tx
      .delete(deliveryPlanStops)
      .where(
        and(
          inArray(deliveryPlanStops.orderId, orderIds),
          eq(deliveryPlanStops.status, 'Pendiente'),
        ),
      )
    await tx
      .update(orderDeliveries)
      .set({ deliveryDate: date })
      .where(inArray(orderDeliveries.orderId, orderIds))
  })
  return { count: orderIds.length, date }
}
