/**
 * Hands ready delivery orders to a rider for a day, and takes them back.
 *
 * Staff pick the orders and the rider; the rider's run of that day (created on
 * demand inside the day's plan) gets the orders, its path is recomputed with
 * the fastest round trip, and the orders leave: `En camino` with that rider.
 * The plan is born `Confirmado`: the old draft/propose step is gone from the
 * flow (a leftover draft of that day is discarded). Orders keep the stock
 * they already hold and their own cash flow, as in `confirmPlan`.
 *
 * A rider can receive more orders, or lose some, until they start the outing:
 * the first mark of any stop of their run closes the run to changes.
 */
import { and, eq, inArray, ne } from 'drizzle-orm'
import { db } from '#/db'
import { isUniqueViolation } from '#/db/errors'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import {
  deliveryPlanRuns,
  deliveryPlanStops,
  deliveryPlans,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import {
  isDate,
  orderedStopIds,
  readPlan,
  recomputeRun,
  warehouseStart,
} from '#/modules/deliveries/services/delivery-plans'
import type { PlanView } from '#/modules/deliveries/services/delivery-plans'
import { requireDeliveryEnabled } from '#/modules/deliveries/services/delivery-settings'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { orders } from '#/modules/orders/db/schema'
import { now } from '#/modules/orders/services/clock'
import { riderAssignments, riders } from '#/modules/riders/db/schema'
import { isUuid } from '#/modules/riders/lib/quantities'
import { nextRouteColor } from '#/modules/routes/lib/route-colors'
import { createOsrmProvider } from '#/modules/routes/services/routing'
import type { RoutingProvider } from '#/modules/routes/services/routing'

export const maxOrdersPerAssignment = 100

const started = () =>
  new AppError(
    'conflict',
    'El repartidor ya inició su recorrido; ya no se puede cambiar su carga de pedidos.',
  )

/** The day's plan, locked; created confirmed when the day has none yet. */
async function lockDayPlan(
  tx: Tx,
  actor: Actor,
  warehouseId: string,
  date: string,
) {
  const stamp = now()
  const existing = (
    await tx
      .select()
      .from(deliveryPlans)
      .where(
        and(
          eq(deliveryPlans.warehouseId, warehouseId),
          eq(deliveryPlans.deliveryDate, date),
        ),
      )
      .for('update')
  ).at(0)
  if (!existing) {
    const [created] = await tx
      .insert(deliveryPlans)
      .values({
        warehouseId,
        deliveryDate: date,
        status: 'Confirmado',
        createdBy: actor.userId,
        createdAt: stamp,
        updatedAt: stamp,
        confirmedAt: stamp,
      })
      .returning()
    return created
  }
  if (existing.status === 'Borrador') {
    await tx
      .delete(deliveryPlanRuns)
      .where(eq(deliveryPlanRuns.planId, existing.id))
    const [confirmed] = await tx
      .update(deliveryPlans)
      .set({ status: 'Confirmado', confirmedAt: stamp, updatedAt: stamp })
      .where(eq(deliveryPlans.id, existing.id))
      .returning()
    return confirmed
  }
  return existing
}

const markedStops = (tx: Tx, runId: string) =>
  tx
    .select({ id: deliveryPlanStops.id })
    .from(deliveryPlanStops)
    .where(
      and(
        eq(deliveryPlanStops.runId, runId),
        ne(deliveryPlanStops.status, 'Pendiente'),
      ),
    )

export type AssignOrdersInput = {
  warehouseId: string
  /** Delivery day, YYYY-MM-DD. */
  date: string
  riderId: string
  orderIds: ReadonlyArray<string>
}

/**
 * Gives the ready orders to the rider: their run of that day gains the stops,
 * is re-optimized, and the orders go `En camino`. Rejects a rider on route
 * with a free load, an inactive or foreign rider, a rider who already started,
 * and orders that are not ready, pending and of that day and warehouse.
 */
export async function assignOrdersToRider(
  actor: Actor,
  input: AssignOrdersInput,
  provider: RoutingProvider = createOsrmProvider(),
): Promise<PlanView> {
  if (!isUuid(input.warehouseId)) {
    throw new AppError('not_found', 'No encontramos ese almacén.')
  }
  authorize(actor, 'warehouse.operate', input.warehouseId)
  await requireDeliveryEnabled()
  if (!isDate(input.date)) throw new AppError('invalid', 'Elige una fecha.')
  if (!isUuid(input.riderId)) {
    throw new AppError('not_found', 'No encontramos a ese repartidor.')
  }
  const orderIds = [...new Set(input.orderIds)]
  if (!orderIds.length) {
    throw new AppError('invalid', 'Elige al menos un pedido.')
  }
  if (orderIds.length > maxOrdersPerAssignment) {
    throw new AppError('invalid', 'Son demasiados pedidos a la vez.')
  }
  if (orderIds.some((id) => !isUuid(id))) {
    throw new AppError('not_found', 'No encontramos alguno de los pedidos.')
  }
  const { warehouseId, date, riderId } = input
  const start = await warehouseStart(db, warehouseId)
  try {
    const planId = await db.transaction(async (tx) => {
      const rider = (
        await tx
          .select()
          .from(riders)
          .where(eq(riders.id, riderId))
          .for('update')
      ).at(0)
      if (!rider || rider.warehouseId !== warehouseId) {
        throw new AppError('not_found', 'No encontramos a ese repartidor.')
      }
      if (!rider.active) {
        throw new AppError('conflict', `${rider.name} está inactivo.`)
      }
      const plan = await lockDayPlan(tx, actor, warehouseId, date)
      const run = (
        await tx
          .select()
          .from(deliveryPlanRuns)
          .where(
            and(
              eq(deliveryPlanRuns.planId, plan.id),
              eq(deliveryPlanRuns.riderId, riderId),
            ),
          )
          .for('update')
      ).at(0)
      const onRoute = await tx
        .select({ id: riderAssignments.id })
        .from(riderAssignments)
        .where(
          and(
            eq(riderAssignments.riderId, riderId),
            eq(riderAssignments.status, 'En ruta'),
          ),
        )
      if (onRoute.some(({ id }) => id !== run?.riderAssignmentId)) {
        throw new AppError(
          'conflict',
          `${rider.name} ya tiene un reparto en ruta. Liquídalo antes de asignarle pedidos.`,
        )
      }
      if (run && (await markedStops(tx, run.id)).length) throw started()
      const current = await tx
        .select({
          orderId: orderDeliveries.orderId,
          warehouseId: orderDeliveries.warehouseId,
          deliveryDate: orderDeliveries.deliveryDate,
          deliveryStatus: orderDeliveries.status,
          readyAt: orderDeliveries.readyAt,
          orderStatus: orders.status,
        })
        .from(orderDeliveries)
        .innerJoin(orders, eq(orders.id, orderDeliveries.orderId))
        .where(inArray(orderDeliveries.orderId, orderIds))
        .for('update', { of: [orderDeliveries, orders] })
      if (current.length !== orderIds.length) {
        throw new AppError('not_found', 'No encontramos alguno de los pedidos.')
      }
      for (const row of current) {
        if (row.warehouseId !== warehouseId || row.deliveryDate !== date) {
          throw new AppError(
            'conflict',
            'Algún pedido no es de este almacén y día de entrega.',
          )
        }
        if (
          row.deliveryStatus !== 'Pendiente' ||
          row.orderStatus !== 'Reservado'
        ) {
          throw new AppError(
            'conflict',
            'Algún pedido ya no está pendiente. Actualiza la lista.',
          )
        }
        if (!row.readyAt) {
          throw new AppError(
            'conflict',
            'Solo se asignan pedidos marcados como listos.',
          )
        }
      }
      let runId = run?.id
      if (!runId) {
        const used = (
          await tx
            .select({ color: deliveryPlanRuns.color })
            .from(deliveryPlanRuns)
            .where(eq(deliveryPlanRuns.planId, plan.id))
        ).map(({ color }) => color)
        const [created] = await tx
          .insert(deliveryPlanRuns)
          .values({ planId: plan.id, riderId, color: nextRouteColor(used) })
          .returning({ id: deliveryPlanRuns.id })
        runId = created.id
      }
      const before = await orderedStopIds(tx, runId)
      const added = await tx
        .insert(deliveryPlanStops)
        .values(
          orderIds.map((orderId, index) => ({
            runId,
            orderId,
            position: before.length + index,
          })),
        )
        .returning({ id: deliveryPlanStops.id })
      await recomputeRun(
        tx,
        provider,
        start,
        runId,
        [...before, ...added.map(({ id }) => id)],
        'optimize',
      )
      const stamp = now()
      await tx
        .update(orderDeliveries)
        .set({
          riderId,
          assignedAt: stamp,
          status: 'En camino',
          onTheWayAt: stamp,
        })
        .where(inArray(orderDeliveries.orderId, orderIds))
      await tx
        .update(deliveryPlans)
        .set({ updatedAt: stamp })
        .where(eq(deliveryPlans.id, plan.id))
      return plan.id
    })
    return await readPlan(db, planId)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        'conflict',
        'Otro usuario está asignando pedidos de este día. Inténtalo de nuevo.',
      )
    }
    throw error
  }
}

/**
 * Takes a pending stop back from the rider (the order returns to the waiting
 * pool, still ready) while the rider has not started; the run is recomputed,
 * or removed when it was left empty without a load.
 */
export async function unassignOrder(
  actor: Actor,
  input: { orderId: string },
  provider: RoutingProvider = createOsrmProvider(),
): Promise<PlanView | null> {
  if (!isUuid(input.orderId)) {
    throw new AppError('not_found', 'No encontramos ese pedido.')
  }
  const head = (
    await db
      .select({
        stopId: deliveryPlanStops.id,
        runId: deliveryPlanStops.runId,
        planId: deliveryPlanRuns.planId,
        warehouseId: deliveryPlans.warehouseId,
      })
      .from(deliveryPlanStops)
      .innerJoin(
        deliveryPlanRuns,
        eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
      )
      .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
      .where(
        and(
          eq(deliveryPlanStops.orderId, input.orderId),
          eq(deliveryPlanStops.status, 'Pendiente'),
        ),
      )
  ).at(0)
  if (!head) {
    throw new AppError(
      'conflict',
      'Este pedido no está asignado a un repartidor.',
    )
  }
  authorize(actor, 'warehouse.operate', head.warehouseId)
  await requireDeliveryEnabled()
  const start = await warehouseStart(db, head.warehouseId)
  const planId = await db.transaction(async (tx) => {
    const run = (
      await tx
        .select()
        .from(deliveryPlanRuns)
        .where(eq(deliveryPlanRuns.id, head.runId))
        .for('update')
    ).at(0)
    if (!run) throw new AppError('not_found', 'No encontramos esa ruta.')
    if ((await markedStops(tx, run.id)).length) throw started()
    const order = (
      await tx
        .select({
          deliveryStatus: orderDeliveries.status,
          orderStatus: orders.status,
        })
        .from(orderDeliveries)
        .innerJoin(orders, eq(orders.id, orderDeliveries.orderId))
        .where(eq(orderDeliveries.orderId, input.orderId))
        .for('update', { of: [orderDeliveries, orders] })
    ).at(0)
    if (
      order?.deliveryStatus !== 'En camino' ||
      order.orderStatus !== 'Reservado'
    ) {
      throw new AppError('conflict', 'Este pedido ya no está en camino.')
    }
    await tx
      .delete(deliveryPlanStops)
      .where(eq(deliveryPlanStops.id, head.stopId))
    await tx
      .update(orderDeliveries)
      .set({
        status: 'Pendiente',
        riderId: null,
        assignedAt: null,
        onTheWayAt: null,
      })
      .where(eq(orderDeliveries.orderId, input.orderId))
    const left = await orderedStopIds(tx, run.id)
    if (!left.length && !run.riderAssignmentId) {
      await tx.delete(deliveryPlanRuns).where(eq(deliveryPlanRuns.id, run.id))
    } else {
      await recomputeRun(tx, provider, start, run.id, left, 'optimize')
    }
    await tx
      .update(deliveryPlans)
      .set({ updatedAt: now() })
      .where(eq(deliveryPlans.id, run.planId))
    return run.planId
  })
  return readPlan(db, planId)
}
