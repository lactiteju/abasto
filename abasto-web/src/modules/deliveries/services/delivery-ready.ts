/**
 * «Listo» flag of a delivery order: staff reviewed the products (stock checked,
 * lines lowered or removed when something is missing, total exact) and the
 * order may leave with a rider. Editing the products clears the flag.
 */
import { eq } from 'drizzle-orm'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import { requireDeliveryEnabled } from '#/modules/deliveries/services/delivery-settings'
import { now } from '#/modules/orders/services/clock'
import { transition } from '#/modules/orders/services/order-actions'
import { isUuid } from '#/modules/riders/lib/quantities'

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
    'Solo se puede revisar un pedido pendiente.',
    async (tx, order) => {
      const delivery = (
        await tx
          .select({ status: orderDeliveries.status })
          .from(orderDeliveries)
          .where(eq(orderDeliveries.orderId, order.id))
          .for('update')
      ).at(0)
      if (!delivery) {
        throw new AppError('conflict', 'Este pedido no es a domicilio.')
      }
      if (delivery.status !== 'Pendiente') {
        throw new AppError(
          'conflict',
          'Este pedido ya salió con un repartidor.',
        )
      }
      await tx
        .update(orderDeliveries)
        .set(
          input.ready
            ? { readyAt: now(), readyBy: actor.userId }
            : { readyAt: null, readyBy: null },
        )
        .where(eq(orderDeliveries.orderId, order.id))
    },
  )
  return { orderId: input.orderId, ready: input.ready }
}
