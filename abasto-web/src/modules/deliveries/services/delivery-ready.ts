/**
 * «Listo» flag of a delivery order: staff reviewed the products (stock checked,
 * lines lowered or removed when something is missing, total exact) and the
 * order may leave with a rider. Editing the products clears the flag.
 */
import { eq, inArray } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import type { DeliveryStatus } from '#/modules/deliveries/db/schema'
import { requireDeliveryEnabled } from '#/modules/deliveries/services/delivery-settings'
import {
  lockOrderBatch,
  openOrderBatch,
} from '#/modules/deliveries/services/order-batch'
import { now } from '#/modules/orders/services/clock'
import { transition } from '#/modules/orders/services/order-actions'
import { isUuid } from '#/modules/riders/lib/quantities'

const notPending = 'Solo se puede revisar un pedido pendiente.'

/** A rider-less, waiting delivery order is the only one that can be reviewed. */
function checkReviewable(delivery: { status: DeliveryStatus } | undefined) {
  if (!delivery) {
    throw new AppError('conflict', 'Este pedido no es a domicilio.')
  }
  if (delivery.status !== 'Pendiente') {
    throw new AppError('conflict', 'Este pedido ya salió con un repartidor.')
  }
}

const readyValues = (actor: Actor, ready: boolean) =>
  ready
    ? { readyAt: now(), readyBy: actor.userId }
    : { readyAt: null, readyBy: null }

/** Marks (or unmarks) a waiting delivery order as ready to leave. */
export async function setDeliveryReady(
  actor: Actor,
  input: { orderId: string; ready: boolean },
): Promise<{ orderId: string; ready: boolean }> {
  await requireDeliveryEnabled()
  if (!isUuid(input.orderId)) {
    throw new AppError('not_found', 'No encontramos ese pedido.')
  }
  await transition(
    (head) => authorize(actor, 'warehouse.operate', head.warehouseId),
    input.orderId,
    ['Reservado'],
    notPending,
    async (tx, order) => {
      const delivery = (
        await tx
          .select({ status: orderDeliveries.status })
          .from(orderDeliveries)
          .where(eq(orderDeliveries.orderId, order.id))
          .for('update')
      ).at(0)
      checkReviewable(delivery)
      await tx
        .update(orderDeliveries)
        .set(readyValues(actor, input.ready))
        .where(eq(orderDeliveries.orderId, order.id))
    },
  )
  return { orderId: input.orderId, ready: input.ready }
}

/** Marks (or unmarks) several waiting delivery orders: all of them or none. */
export async function setOrdersReady(
  actor: Actor,
  input: {
    warehouseId: string
    orderIds: ReadonlyArray<string>
    ready: boolean
  },
): Promise<{ count: number }> {
  const orderIds = await openOrderBatch(actor, input)
  await db.transaction(async (tx) => {
    const batch = await lockOrderBatch(tx, input.warehouseId, orderIds)
    for (const { order, delivery } of batch) {
      if (order.status !== 'Reservado') {
        throw new AppError('conflict', notPending)
      }
      checkReviewable(delivery)
    }
    await tx
      .update(orderDeliveries)
      .set(readyValues(actor, input.ready))
      .where(inArray(orderDeliveries.orderId, orderIds))
  })
  return { count: orderIds.length }
}
