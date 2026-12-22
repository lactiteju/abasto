import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import {
  deliveryPlanStops,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import { appendMovement } from '#/modules/inventory/services/stock-ledger'
import { notifyOrderClosed } from '#/modules/notifications/services/events'
import { flushPushSoon } from '#/modules/notifications/services/outbox'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { orders } from '#/modules/orders/db/schema'
import type { OrderStatus } from '#/modules/orders/db/schema'
import { now } from '#/modules/orders/services/clock'
import { expireOverdueOrders } from '#/modules/orders/services/expiry'
import { orderNotFound, readOrder } from '#/modules/orders/services/order-reads'
import type { OrderDetail } from '#/modules/orders/services/order-reads'
import { settlePickup } from '#/modules/orders/services/pickup-gate'
import type {
  PickupPayment,
  PickupReceipt,
} from '#/modules/orders/services/pickup-gate'
import {
  allocationsOf,
  hasExpiredLot,
  lockLotsInOrder,
  releaseReserved,
} from '#/modules/orders/services/reservations'

type Order = typeof orders.$inferSelect
type Guard = (head: { warehouseId: string; customerId: string }) => void

const expiredOrder = () =>
  new AppError(
    'conflict',
    'El pedido venció y se liberó el producto. Crea un pedido nuevo.',
  )

/**
 * Runs one status change: `guard` authorizes it from the order's warehouse
 * and owner (throwing when refused), overdue orders expire first (committed
 * even when this order turns out expired), then the order is locked and the
 * transition checked.
 */
export async function transition(
  guard: Guard,
  orderId: string,
  from: ReadonlyArray<OrderStatus>,
  notAllowed: string,
  apply: (tx: Tx, order: Order) => Promise<void>,
): Promise<OrderDetail> {
  const head = (
    await db
      .select({
        warehouseId: orders.warehouseId,
        customerId: orders.customerId,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
  ).at(0)
  if (!head) throw orderNotFound()
  guard(head)
  const outcome = await db.transaction(async (tx) => {
    await expireOverdueOrders(tx, head.warehouseId)
    const order = (
      await tx.select().from(orders).where(eq(orders.id, orderId)).for('update')
    ).at(0)
    if (!order) throw orderNotFound()
    if (order.status === 'Vencido') return null
    if (!from.includes(order.status)) throw new AppError('conflict', notAllowed)
    await apply(tx, order)
    return readOrder(tx, orderId)
  })
  flushPushSoon()
  if (!outcome) throw expiredOrder()
  return outcome
}

const operate = (actor: Actor) => (head: { warehouseId: string }) =>
  authorize(actor, 'warehouse.operate', head.warehouseId)

/**
 * Cancels an order inside the caller's transaction: releases its reserved
 * units and closes it. A delivery order's own row follows it, and a plan stop
 * that was not settled yet becomes "No entregado (cancelado)".
 */
export async function cancelInTx(tx: Tx, order: Order) {
  await releaseReserved(tx, [order.id])
  await tx
    .update(orders)
    .set({ status: 'Cancelado', closedAt: now() })
    .where(eq(orders.id, order.id))
  if (order.fulfillment === 'delivery') {
    await tx
      .update(orderDeliveries)
      .set({ status: 'Cancelado' })
      .where(eq(orderDeliveries.orderId, order.id))
    await tx
      .update(deliveryPlanStops)
      .set({
        status: 'No entregado',
        reason: 'Pedido cancelado',
        resolution: 'Cancelado',
        markedAt: now(),
      })
      .where(
        and(
          eq(deliveryPlanStops.orderId, order.id),
          isNull(deliveryPlanStops.settledAt),
          inArray(deliveryPlanStops.status, ['Pendiente', 'Entregado']),
        ),
      )
  }
}

/** Cancels from the given statuses and releases the reserved units. */
export const cancelOrderWith = (
  guard: Guard,
  orderId: string,
  from: ReadonlyArray<OrderStatus>,
  notAllowed: string,
  /** Extra check inside the transaction, before anything is released. */
  check?: (tx: Tx, order: Order) => Promise<void>,
) =>
  transition(guard, orderId, from, notAllowed, async (tx, order) => {
    await check?.(tx, order)
    await cancelInTx(tx, order)
  })

/** Reservado → Cancelado; releases the reserved units. */
export const cancelOrder = (actor: Actor, orderId: string) =>
  cancelOrderWith(
    operate(actor),
    orderId,
    ['Reservado'],
    'Solo se puede cancelar un pedido reservado.',
  )

export type PickupResult = OrderDetail & { payment: PickupReceipt }

/**
 * Delivers a Reservado order inside the caller's transaction (warehouse stock
 * lock already taken): settles the cash payment, appends one `sale` movement
 * per allocation, lowers `on_hand` and `reserved` together and marks the
 * order Recogido. Shared by the pickup and the sell-now path. An order with a
 * past-expiry lot is refused unless `allowExpired` (a confirmed counter sale).
 */
export async function deliverInTx(
  tx: Tx,
  order: Order,
  payment: PickupPayment | undefined,
  actorId: string,
  { allowExpired }: { allowExpired?: boolean } = {},
): Promise<PickupReceipt> {
  if (!allowExpired && (await hasExpiredLot(tx, order.id))) {
    throw new AppError(
      'conflict',
      'Un lote de este pedido ya caducó. Cancélalo y crea un pedido nuevo.',
    )
  }
  const receipt = await settlePickup(tx, order, payment, actorId)
  const allocations = await allocationsOf(tx, order.id)
  const locked = await lockLotsInOrder(
    tx,
    allocations.map((a) => a.lotId),
  )
  for (const { lotId, quantity } of allocations) {
    await appendMovement(
      tx,
      locked.get(lotId)!,
      {
        type: 'sale',
        quantity: -quantity,
        reason: 'Pedido recogido',
        reference: order.id,
        actorId,
      },
      { fromReserved: true },
    )
  }
  await tx
    .update(orders)
    .set({ status: 'Recogido', closedAt: now() })
    .where(eq(orders.id, order.id))
  return receipt
}

/**
 * Reservado → Recogido (whole order), paid in cash, in one transaction. An
 * order with past-expiry units needs `confirmExpired`.
 */
export async function pickupOrder(
  actor: Actor,
  orderId: string,
  payment: PickupPayment | undefined,
  { confirmExpired }: { confirmExpired?: boolean } = {},
): Promise<PickupResult> {
  let receipt: PickupReceipt | undefined
  const detail = await transition(
    operate(actor),
    orderId,
    ['Reservado'],
    'Solo se puede entregar un pedido reservado.',
    async (tx, order) => {
      if (order.fulfillment === 'delivery') {
        throw new AppError(
          'conflict',
          'Un pedido a domicilio se entrega desde Rutas › Pedidos.',
        )
      }
      receipt = await deliverInTx(tx, order, payment, actor.userId, {
        allowExpired: confirmExpired,
      })
      await notifyOrderClosed(tx, order)
    },
  )
  return { ...detail, payment: receipt! }
}
