/**
 * Delivery runs listed in Rutas › Salidas. Read only, and available with home
 * delivery turned off so open money is never hidden.
 */
import { and, asc, eq, exists, gte, inArray, isNull, or } from 'drizzle-orm'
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
import type { PlanRunView } from '#/modules/deliveries/services/delivery-plans'
import { orders } from '#/modules/orders/db/schema'
import { businessDate } from '#/modules/orders/services/clock'
import { riders } from '#/modules/riders/db/schema'
import { isUuid } from '#/modules/riders/lib/quantities'

const maxRuns = 200

export type DeliveryOuting = PlanRunView & {
  /** Plan day (YYYY-MM-DD). */
  date: string
}

/** Confirmed runs of today or later, plus older ones with open stops or money. */
export async function listDeliveryOutings(
  actor: Actor,
  input: { warehouseId: string },
): Promise<DeliveryOuting[]> {
  if (!isUuid(input.warehouseId)) {
    throw new AppError('not_found', 'No encontramos ese almacén.')
  }
  authorize(actor, 'warehouse.operate', input.warehouseId)
  const stopOfRun = eq(deliveryPlanStops.runId, deliveryPlanRuns.id)
  const anyStop = db
    .select({ id: deliveryPlanStops.id })
    .from(deliveryPlanStops)
    .where(stopOfRun)
  const openStop = db
    .select({ id: deliveryPlanStops.id })
    .from(deliveryPlanStops)
    .where(
      and(
        stopOfRun,
        or(
          eq(deliveryPlanStops.status, 'Pendiente'),
          and(
            eq(deliveryPlanStops.status, 'Entregado'),
            isNull(deliveryPlanStops.settledAt),
          ),
        ),
      ),
    )
  const runs = await db
    .select({
      run: deliveryPlanRuns,
      date: deliveryPlans.deliveryDate,
      riderName: riders.name,
    })
    .from(deliveryPlanRuns)
    .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
    .innerJoin(riders, eq(riders.id, deliveryPlanRuns.riderId))
    .where(
      and(
        eq(deliveryPlans.warehouseId, input.warehouseId),
        eq(deliveryPlans.status, 'Confirmado'),
        exists(anyStop),
        or(gte(deliveryPlans.deliveryDate, businessDate()), exists(openStop)),
      ),
    )
    // Oldest first: the limit must never drop money still to collect.
    .orderBy(asc(deliveryPlans.deliveryDate), asc(riders.name))
    .limit(maxRuns)
  if (!runs.length) return []
  const stops = await db
    .select({
      stop: deliveryPlanStops,
      customerName: customers.name,
      address: orderDeliveries.address,
      latitude: orderDeliveries.latitude,
      longitude: orderDeliveries.longitude,
      totalCents: orders.totalCents,
      cashTenderedCents: orderDeliveries.cashTenderedCents,
    })
    .from(deliveryPlanStops)
    .innerJoin(
      orderDeliveries,
      eq(orderDeliveries.orderId, deliveryPlanStops.orderId),
    )
    .innerJoin(orders, eq(orders.id, deliveryPlanStops.orderId))
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(
      inArray(
        deliveryPlanStops.runId,
        runs.map(({ run }) => run.id),
      ),
    )
    .orderBy(asc(deliveryPlanStops.position))
  return runs.map(({ run, date, riderName }) => ({
    id: run.id,
    date,
    riderId: run.riderId,
    riderName,
    color: run.color,
    riderAssignmentId: run.riderAssignmentId,
    geometry: run.geometry,
    distanceKm: run.distanceKm,
    durationMin: run.durationMin,
    computedAt: run.computedAt,
    stops: stops
      .filter(({ stop }) => stop.runId === run.id)
      .map(({ stop, ...order }) => ({
        ...order,
        id: stop.id,
        orderId: stop.orderId,
        position: stop.position,
        status: stop.status,
        reason: stop.reason,
        cashReportedCents: stop.cashReportedCents,
        markedAt: stop.markedAt,
        resolution: stop.resolution,
        settledAt: stop.settledAt,
      })),
  }))
}
