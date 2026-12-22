/**
 * Stop-level marks of a confirmed delivery plan: delivered, not delivered
 * (reschedule or cancel) and the posting of cash and stock of delivered stops.
 * Pure service functions over an actor, a stop and a client mark id, so the
 * web console uses them now and the rider mobile API will reuse them.
 *
 * - Actor: staff with `warehouse.operate` on the plan's warehouse, or the rider
 *   of the stop's run (`riders.id` = run.riderId; riders have no login yet).
 * - Idempotency: the mark id is stored on the stop; resending it replays the
 *   stored result, a different id on an already marked stop is a conflict.
 * - Offline: `markedAt` is the client's time (never in the future).
 * - Money/stock: a rider's mark NEVER posts: the stop is recorded Entregado
 *   with the cash they declare, the order stays Reservado, and cash plus stock
 *   post when the rider is back, through `settleRiderDeliveries` (or
 *   `settleDeliveredStops` for a whole plan) with the drawer open. A staff
 *   correction posts at once through the same `deliverInTx` as
 *   `markDelivered` when the drawer is open; `settledAt` tells which is which.
 */
import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import {
  drawerClosed,
  lockOpenSession,
} from '#/modules/cash/services/cash-ledger'
import {
  deliveryPlanRuns,
  deliveryPlanStops,
  deliveryPlans,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import type {
  PlanStopStatus,
  StopResolution,
} from '#/modules/deliveries/db/schema'
import {
  effectiveMarkedAt,
  isFailAction,
  isFailReason,
  maxMarkIdLength,
  reasonText,
  rescheduleDate,
} from '#/modules/deliveries/lib/stop-marks'
import type {
  StopFailAction,
  StopFailReason,
} from '#/modules/deliveries/lib/stop-marks'
import {
  readDeliveryCutoff,
  requireDeliveryEnabled,
} from '#/modules/deliveries/services/delivery-settings'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { notifyOrderClosed } from '#/modules/notifications/services/events'
import type { orders } from '#/modules/orders/db/schema'
import { businessTimeZone, now } from '#/modules/orders/services/clock'
import {
  cancelInTx,
  deliverInTx,
  transition,
} from '#/modules/orders/services/order-actions'
import { isUuid } from '#/modules/riders/lib/quantities'

/** Who marks: staff of the warehouse, or the rider of the stop's run. */
export type StopActor =
  | { kind: 'staff'; actor: Actor }
  | {
      kind: 'rider'
      /** `riders.id`; must equal the run's rider. */
      riderId: string
      /** Login of the rider, recorded on the cash movement. */
      userId: string
    }

export type StopMarkResult = {
  stopId: string
  status: PlanStopStatus
  resolution: StopResolution | null
  /** Cash and stock posted (delivered stops only; false while the drawer was closed). */
  settled: boolean
  /** The mark id had been applied before: nothing changed. */
  replayed: boolean
}

const stopNotFound = () =>
  new AppError('not_found', 'No encontramos esa parada.')

const alreadyMarked = () => new AppError('conflict', 'Esta parada ya se marcó.')

const userIdOf = (who: StopActor) =>
  who.kind === 'staff' ? who.actor.userId : who.userId

type StopHead = {
  stopId: string
  orderId: string
  warehouseId: string
  riderId: string
  planDate: string
  planConfirmed: boolean
}

async function readHead(stopId: string): Promise<StopHead> {
  if (!isUuid(stopId)) throw stopNotFound()
  const head = (
    await db
      .select({
        stopId: deliveryPlanStops.id,
        orderId: deliveryPlanStops.orderId,
        warehouseId: deliveryPlans.warehouseId,
        riderId: deliveryPlanRuns.riderId,
        planDate: deliveryPlans.deliveryDate,
        planStatus: deliveryPlans.status,
      })
      .from(deliveryPlanStops)
      .innerJoin(
        deliveryPlanRuns,
        eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
      )
      .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
      .where(eq(deliveryPlanStops.id, stopId))
  ).at(0)
  if (!head) throw stopNotFound()
  return {
    stopId: head.stopId,
    orderId: head.orderId,
    warehouseId: head.warehouseId,
    riderId: head.riderId,
    planDate: head.planDate,
    planConfirmed: head.planStatus === 'Confirmado',
  }
}

/** Staff of the warehouse, or the rider of this very run; anyone else is refused. */
export function authorizeStop(
  who: StopActor,
  head: Pick<StopHead, 'warehouseId' | 'riderId'>,
) {
  if (who.kind === 'staff') {
    authorize(who.actor, 'warehouse.operate', head.warehouseId)
    return
  }
  if (who.riderId !== head.riderId) {
    throw new AppError('forbidden', 'No tienes permiso para esta acción.')
  }
}

function checkMarkId(markId: string) {
  if (typeof markId !== 'string' || !markId.trim()) {
    throw new AppError('invalid', 'Falta el identificador de la marca.')
  }
  if (markId.length > maxMarkIdLength) {
    throw new AppError('invalid', 'El identificador de la marca es muy largo.')
  }
}

async function readResult(
  executor: Pick<typeof db, 'select'>,
  stopId: string,
  replayed: boolean,
): Promise<StopMarkResult> {
  const stop = (
    await executor
      .select()
      .from(deliveryPlanStops)
      .where(eq(deliveryPlanStops.id, stopId))
  ).at(0)
  if (!stop) throw stopNotFound()
  return {
    stopId,
    status: stop.status,
    resolution: stop.resolution,
    settled: stop.settledAt !== null,
    replayed,
  }
}

/**
 * Locks the stop, then decides: `replay` when the mark id was applied, an error
 * when it was marked with another id, or the stop row to mark.
 */
async function lockPendingStop(tx: Tx, stopId: string, markId: string) {
  const stop = (
    await tx
      .select()
      .from(deliveryPlanStops)
      .where(eq(deliveryPlanStops.id, stopId))
      .for('update')
  ).at(0)
  if (!stop) throw stopNotFound()
  if (stop.markId === markId) return 'replay' as const
  if (stop.status !== 'Pendiente') throw alreadyMarked()
  return stop
}

/** Posts the cash and stock of a delivered order through the pickup path. */
async function postDelivery(
  tx: Tx,
  order: typeof orders.$inferSelect,
  userId: string,
) {
  const delivery = (
    await tx
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, order.id))
      .for('update')
  ).at(0)
  if (!delivery)
    throw new AppError('conflict', 'Este pedido no es a domicilio.')
  if (delivery.status !== 'En camino') {
    throw new AppError('conflict', 'Este pedido ya no está en camino.')
  }
  await deliverInTx(
    tx,
    order,
    {
      terms: 'contado',
      tenderedCents: delivery.cashTenderedCents ?? order.totalCents,
    },
    userId,
  )
  await tx
    .update(orderDeliveries)
    .set({ status: 'Entregado', deliveredAt: now() })
    .where(eq(orderDeliveries.orderId, order.id))
  await notifyOrderClosed(tx, order)
}

/** True when the warehouse drawer is open (and locked for this transaction). */
async function drawerIsOpen(tx: Tx, warehouseId: string) {
  const closed = drawerClosed()
  try {
    await lockOpenSession(tx, warehouseId, () => closed)
    return true
  } catch (error) {
    if (error === closed) return false
    throw error
  }
}

export type MarkDeliveredInput = {
  stopId: string
  /** Client id of this mark; resending it is a no-op. */
  markId: string
  /** Cash the rider says they collected; defaults to the order total. */
  cashReportedCents?: number | null
  /** When the rider marked it (offline queue); capped at the server time. */
  markedAt?: Date | null
}

/** Marks a stop delivered; see the module note for cash and stock. */
export async function markStopDelivered(
  who: StopActor,
  input: MarkDeliveredInput,
): Promise<StopMarkResult> {
  await requireDeliveryEnabled()
  checkMarkId(input.markId)
  const reported = input.cashReportedCents ?? null
  if (reported !== null && (!Number.isSafeInteger(reported) || reported < 0)) {
    throw new AppError('invalid', 'El efectivo reportado no es válido.')
  }
  const head = await readHead(input.stopId)
  authorizeStop(who, head)
  if (!head.planConfirmed) {
    throw new AppError('conflict', 'El plan todavía no está confirmado.')
  }
  let replayed = false
  await transition(
    () => authorizeStop(who, head),
    head.orderId,
    ['Reservado'],
    'Solo se puede entregar un pedido pendiente.',
    async (tx, order) => {
      const stop = await lockPendingStop(tx, head.stopId, input.markId)
      if (stop === 'replay') {
        replayed = true
        return
      }
      const stamp = now()
      const settled =
        who.kind === 'staff' && (await drawerIsOpen(tx, order.warehouseId))
          ? (await postDelivery(tx, order, userIdOf(who)), true)
          : false
      await tx
        .update(deliveryPlanStops)
        .set({
          status: 'Entregado',
          reason: null,
          resolution: null,
          cashReportedCents: reported ?? order.totalCents,
          markedAt: effectiveMarkedAt(input.markedAt, stamp),
          markId: input.markId,
          settledAt: settled ? stamp : null,
        })
        .where(eq(deliveryPlanStops.id, stop.id))
    },
  ).catch(async (error: unknown) => {
    // A replay of a stop whose order has moved on (delivered, cancelled)
    // still answers with the stored result.
    if (await wasMarkedWith(head.stopId, input.markId)) {
      replayed = true
      return
    }
    throw error
  })
  return readResult(db, head.stopId, replayed)
}

async function wasMarkedWith(stopId: string, markId: string) {
  const row = (
    await db
      .select({ markId: deliveryPlanStops.markId })
      .from(deliveryPlanStops)
      .where(eq(deliveryPlanStops.id, stopId))
  ).at(0)
  return row?.markId === markId
}

export type MarkFailedInput = {
  stopId: string
  markId: string
  reason: StopFailReason
  /** Free text, kept only with the reason "Otro". */
  note?: string | null
  /** Reprogramar (default): back to the unplanned pool for the next day. Cancelar: staff only, stock returns. */
  action?: StopFailAction
  markedAt?: Date | null
}

/**
 * Marks a stop not delivered. The order goes back to pending (next delivery
 * day, no rider, unplanned) or is cancelled with its stock released; only
 * staff may cancel.
 */
export async function markStopFailed(
  who: StopActor,
  input: MarkFailedInput,
): Promise<StopMarkResult> {
  await requireDeliveryEnabled()
  checkMarkId(input.markId)
  if (!isFailReason(input.reason)) {
    throw new AppError('invalid', 'Elige el motivo.')
  }
  const action = input.action ?? 'Reprogramar'
  if (!isFailAction(action)) {
    throw new AppError('invalid', 'Elige qué hacer con el pedido.')
  }
  const head = await readHead(input.stopId)
  authorizeStop(who, head)
  if (action === 'Cancelar' && who.kind !== 'staff') {
    throw new AppError('forbidden', 'Solo el almacén puede cancelar el pedido.')
  }
  if (!head.planConfirmed) {
    throw new AppError('conflict', 'El plan todavía no está confirmado.')
  }
  const cutoff = await readDeliveryCutoff()
  let replayed = false
  await transition(
    () => authorizeStop(who, head),
    head.orderId,
    ['Reservado'],
    'Solo se puede marcar un pedido pendiente.',
    async (tx, order) => {
      const stop = await lockPendingStop(tx, head.stopId, input.markId)
      if (stop === 'replay') {
        replayed = true
        return
      }
      const stamp = now()
      await tx
        .update(deliveryPlanStops)
        .set({
          status: 'No entregado',
          reason: reasonText(input.reason, input.note),
          resolution: action === 'Cancelar' ? 'Cancelado' : 'Reprogramado',
          cashReportedCents: null,
          markedAt: effectiveMarkedAt(input.markedAt, stamp),
          markId: input.markId,
          settledAt: null,
        })
        .where(eq(deliveryPlanStops.id, stop.id))
      if (action === 'Cancelar') {
        await cancelInTx(tx, order)
        return
      }
      await tx
        .update(orderDeliveries)
        .set({
          status: 'Pendiente',
          riderId: null,
          assignedAt: null,
          onTheWayAt: null,
          deliveryDate: rescheduleDate(
            head.planDate,
            stamp,
            cutoff,
            businessTimeZone,
          ),
        })
        .where(eq(orderDeliveries.orderId, order.id))
    },
  ).catch(async (error: unknown) => {
    if (await wasMarkedWith(head.stopId, input.markId)) {
      replayed = true
      return
    }
    throw error
  })
  return readResult(db, head.stopId, replayed)
}

/**
 * Posts the cash and stock of the plan's delivered stops that were recorded
 * while the drawer was closed. Staff only; needs the drawer open. Each stop
 * posts in its own transaction, so a failure keeps what was already posted.
 */
export async function settleDeliveredStops(
  actor: Actor,
  input: { planId: string },
): Promise<{ settled: number; remaining: number }> {
  await requireDeliveryEnabled()
  if (!isUuid(input.planId)) {
    throw new AppError('not_found', 'No encontramos ese plan de entregas.')
  }
  const plan = (
    await db
      .select({ warehouseId: deliveryPlans.warehouseId })
      .from(deliveryPlans)
      .where(eq(deliveryPlans.id, input.planId))
  ).at(0)
  if (!plan) {
    throw new AppError('not_found', 'No encontramos ese plan de entregas.')
  }
  authorize(actor, 'warehouse.operate', plan.warehouseId)
  return settleQueue(actor, () =>
    openStops(eq(deliveryPlanRuns.planId, input.planId)),
  )
}

const openStops = (scope: SQL | undefined) =>
  db
    .select({ id: deliveryPlanStops.id, orderId: deliveryPlanStops.orderId })
    .from(deliveryPlanStops)
    .innerJoin(
      deliveryPlanRuns,
      eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
    )
    .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
    .where(
      and(
        scope,
        eq(deliveryPlanStops.status, 'Entregado'),
        isNull(deliveryPlanStops.settledAt),
      ),
    )
    .orderBy(asc(deliveryPlanStops.markedAt), asc(deliveryPlanStops.id))

/**
 * Posts every delivered, unsettled stop of one rider in a warehouse (all their
 * days): the «Liquidar entregas» step when the rider is back. Staff only; needs
 * the drawer open. Works with home delivery turned off: that money is already
 * out with the rider.
 */
export async function settleRiderDeliveries(
  actor: Actor,
  input: { warehouseId: string; riderId: string },
): Promise<{ settled: number; remaining: number }> {
  if (!isUuid(input.warehouseId) || !isUuid(input.riderId)) {
    throw new AppError('not_found', 'No encontramos al repartidor.')
  }
  authorize(actor, 'warehouse.operate', input.warehouseId)
  return settleQueue(actor, () =>
    openStops(
      and(
        eq(deliveryPlans.warehouseId, input.warehouseId),
        eq(deliveryPlanRuns.riderId, input.riderId),
      ),
    ),
  )
}

async function settleQueue(
  actor: Actor,
  open: () => ReturnType<typeof openStops>,
): Promise<{ settled: number; remaining: number }> {
  const queue = await open()
  let settled = 0
  for (const stop of queue) {
    await transition(
      (head) => authorize(actor, 'warehouse.operate', head.warehouseId),
      stop.orderId,
      ['Reservado'],
      'Este pedido ya no está pendiente.',
      async (tx, order) => {
        const locked = (
          await tx
            .select()
            .from(deliveryPlanStops)
            .where(
              and(
                eq(deliveryPlanStops.id, stop.id),
                inArray(deliveryPlanStops.status, ['Entregado']),
                isNull(deliveryPlanStops.settledAt),
              ),
            )
            .for('update')
        ).at(0)
        if (!locked) return
        // Throws the drawer-closed refusal when nothing can be posted.
        await lockOpenSession(tx, order.warehouseId, drawerClosed)
        await postDelivery(tx, order, actor.userId)
        await tx
          .update(deliveryPlanStops)
          .set({ settledAt: now() })
          .where(eq(deliveryPlanStops.id, stop.id))
        settled += 1
      },
    )
  }
  return { settled, remaining: (await open()).length }
}
