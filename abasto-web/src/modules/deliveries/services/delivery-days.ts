/** Days with open delivery orders, for the day chips of the Pedidos tab. */
import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import { requireDeliveryEnabled } from '#/modules/deliveries/services/delivery-settings'
import { orders } from '#/modules/orders/db/schema'
import { businessDate } from '#/modules/orders/services/clock'
import { isUuid } from '#/modules/riders/lib/quantities'

export type DeliveryDay = {
  date: string
  /** Waiting orders not marked «Listo» yet. */
  review: number
  /** Waiting orders marked «Listo», without a rider. */
  ready: number
  /** Orders with a rider. */
  out: number
}

export type DeliveryDays = { today: string; days: DeliveryDay[] }

/** The warehouse's delivery days that still have an open order, oldest first. */
export async function listDeliveryDays(
  actor: Actor,
  input: { warehouseId: string },
): Promise<DeliveryDays> {
  if (!isUuid(input.warehouseId)) {
    throw new AppError('not_found', 'No encontramos ese almacén.')
  }
  authorize(actor, 'warehouse.operate', input.warehouseId)
  await requireDeliveryEnabled()
  const days = await db
    .select({
      date: orderDeliveries.deliveryDate,
      review: sql<number>`count(*) filter (where ${orderDeliveries.status} = 'Pendiente' and ${orderDeliveries.readyAt} is null)::int`,
      ready: sql<number>`count(*) filter (where ${orderDeliveries.status} = 'Pendiente' and ${orderDeliveries.readyAt} is not null)::int`,
      out: sql<number>`count(*) filter (where ${orderDeliveries.status} = 'En camino')::int`,
    })
    .from(orderDeliveries)
    .innerJoin(orders, eq(orders.id, orderDeliveries.orderId))
    .where(
      and(
        eq(orderDeliveries.warehouseId, input.warehouseId),
        eq(orders.status, 'Reservado'),
      ),
    )
    .groupBy(orderDeliveries.deliveryDate)
    .orderBy(asc(orderDeliveries.deliveryDate))
  return { today: businessDate(), days }
}
