/** Reads for the Pedidos tab of Entregas: the day's delivery orders and what is left to settle. */
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { customers } from '#/modules/customers/db/schema'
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
import { orderStage } from '#/modules/deliveries/lib/order-stage'
import type { OrderStage } from '#/modules/deliveries/lib/order-stage'
import { isDate } from '#/modules/deliveries/services/delivery-plans'
import { requireDeliveryEnabled } from '#/modules/deliveries/services/delivery-settings'
import { orderLines, orders } from '#/modules/orders/db/schema'
import { riders } from '#/modules/riders/db/schema'
import { isUuid } from '#/modules/riders/lib/quantities'

export type DeliveryOrderRow = {
  orderId: string
  customerName: string
  phone: string
  address: string
  references: string
  /** Total the customer pays, delivery fee included. */
  totalCents: number
  feeCents: number
  cashTenderedCents: number | null
  /** When the order was placed. */
  createdAt: Date
  /** Distance from the warehouse, in kilometers. */
  distanceKm: number
  lineCount: number
  /** Boxes/pieces across the lines (in each line's presentation). */
  quantity: number
  readyAt: Date | null
  riderId: string | null
  riderName: string | null
  runId: string | null
  runColor: string | null
  stop: {
    id: string
    status: PlanStopStatus
    resolution: StopResolution | null
    reason: string | null
    cashReportedCents: number | null
    settledAt: Date | null
  } | null
  stage: OrderStage
}

/** The day's delivery orders of a warehouse, with the stop each has in the day's plan. */
export async function listDeliveryOrders(
  actor: Actor,
  input: { warehouseId: string; date: string },
): Promise<DeliveryOrderRow[]> {
  if (!isUuid(input.warehouseId)) {
    throw new AppError('not_found', 'No encontramos ese almacén.')
  }
  authorize(actor, 'warehouse.operate', input.warehouseId)
  if (!isDate(input.date)) throw new AppError('invalid', 'Elige una fecha.')
  await requireDeliveryEnabled()

  const stopRows = await db
    .select({
      stop: deliveryPlanStops,
      runId: deliveryPlanRuns.id,
      color: deliveryPlanRuns.color,
      riderId: deliveryPlanRuns.riderId,
      riderName: riders.name,
    })
    .from(deliveryPlanStops)
    .innerJoin(
      deliveryPlanRuns,
      eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
    )
    .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
    .innerJoin(riders, eq(riders.id, deliveryPlanRuns.riderId))
    .where(
      and(
        eq(deliveryPlans.warehouseId, input.warehouseId),
        eq(deliveryPlans.deliveryDate, input.date),
      ),
    )
  // A rescheduled order has a failed stop here and a new date: keep showing it.
  const live = new Map<string, (typeof stopRows)[number]>()
  for (const row of stopRows) {
    const known = live.get(row.stop.orderId)
    if (!known || known.stop.status === 'No entregado') {
      live.set(row.stop.orderId, row)
    }
  }
  const startedRuns = new Set(
    stopRows
      .filter(({ stop }) => stop.status !== 'Pendiente')
      .map(({ runId }) => runId),
  )
  const planned = [...live.keys()]
  const rows = await db
    .select({
      orderId: orderDeliveries.orderId,
      customerName: customers.name,
      phone: orderDeliveries.phone,
      address: orderDeliveries.address,
      references: orderDeliveries.references,
      totalCents: orders.totalCents,
      feeCents: orderDeliveries.feeCents,
      cashTenderedCents: orderDeliveries.cashTenderedCents,
      createdAt: orders.createdAt,
      distanceKm: orderDeliveries.distanceKm,
      orderStatus: orders.status,
      deliveryStatus: orderDeliveries.status,
      readyAt: orderDeliveries.readyAt,
      riderId: orderDeliveries.riderId,
      riderName: riders.name,
      lineCount: sql<number>`(select count(*)::int from ${orderLines} where ${orderLines.orderId} = ${orders.id})`,
      quantity: sql<number>`(select coalesce(sum(${orderLines.quantity}), 0)::int from ${orderLines} where ${orderLines.orderId} = ${orders.id})`,
    })
    .from(orderDeliveries)
    .innerJoin(orders, eq(orders.id, orderDeliveries.orderId))
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .leftJoin(riders, eq(riders.id, orderDeliveries.riderId))
    .where(
      and(
        eq(orderDeliveries.warehouseId, input.warehouseId),
        or(
          eq(orderDeliveries.deliveryDate, input.date),
          planned.length
            ? inArray(orderDeliveries.orderId, planned)
            : undefined,
        ),
      ),
    )
    .orderBy(asc(orders.createdAt), asc(orders.id))
  return rows.map(({ orderStatus, deliveryStatus, ...row }) => {
    const found = live.get(row.orderId)
    const stop = found?.stop ?? null
    const riderName = found?.riderName ?? row.riderName
    return {
      ...row,
      riderName,
      riderId: found?.riderId ?? row.riderId,
      runId: found?.runId ?? null,
      runColor: found?.color ?? null,
      stop: stop && {
        id: stop.id,
        status: stop.status,
        resolution: stop.resolution,
        reason: stop.reason,
        cashReportedCents: stop.cashReportedCents,
        settledAt: stop.settledAt,
      },
      stage: orderStage({
        orderStatus,
        deliveryStatus,
        readyAt: row.readyAt,
        riderName,
        stopStatus: stop?.status ?? null,
        runStarted: found ? startedRuns.has(found.runId) : false,
      }),
    }
  })
}

export type UnsettledRider = {
  riderId: string
  riderName: string
  /** Delivered stops whose cash and stock are not posted yet. */
  stops: number
  totalCents: number
  reportedCents: number
}

/** Riders with delivered stops still waiting to be settled in the drawer. */
export async function listUnsettledDeliveries(
  actor: Actor,
  input: { warehouseId: string },
): Promise<UnsettledRider[]> {
  if (!isUuid(input.warehouseId)) {
    throw new AppError('not_found', 'No encontramos ese almacén.')
  }
  authorize(actor, 'warehouse.operate', input.warehouseId)
  await requireDeliveryEnabled()
  const rows = await db
    .select({
      riderId: deliveryPlanRuns.riderId,
      riderName: riders.name,
      totalCents: orders.totalCents,
      reportedCents: deliveryPlanStops.cashReportedCents,
    })
    .from(deliveryPlanStops)
    .innerJoin(
      deliveryPlanRuns,
      eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
    )
    .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
    .innerJoin(riders, eq(riders.id, deliveryPlanRuns.riderId))
    .innerJoin(orders, eq(orders.id, deliveryPlanStops.orderId))
    .where(
      and(
        eq(deliveryPlans.warehouseId, input.warehouseId),
        eq(deliveryPlanStops.status, 'Entregado'),
        isNull(deliveryPlanStops.settledAt),
      ),
    )
    .orderBy(asc(riders.name))
  const byRider = new Map<string, UnsettledRider>()
  for (const row of rows) {
    const current = byRider.get(row.riderId) ?? {
      riderId: row.riderId,
      riderName: row.riderName,
      stops: 0,
      totalCents: 0,
      reportedCents: 0,
    }
    current.stops += 1
    current.totalCents += row.totalCents
    current.reportedCents += row.reportedCents ?? row.totalCents
    byRider.set(row.riderId, current)
  }
  return [...byRider.values()]
}
