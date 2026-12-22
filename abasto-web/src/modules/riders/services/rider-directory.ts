/** Read side of /repartidores: the warehouse's riders and one rider's file. */
import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { authorize, can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import {
  deliveryPlanRuns,
  deliveryPlanStops,
  deliveryPlans,
} from '#/modules/deliveries/db/schema'
import { runSummary } from '#/modules/deliveries/lib/stop-marks'
import { orders } from '#/modules/orders/db/schema'
import { businessDate } from '#/modules/orders/services/clock'
import { riderAssignments, riders } from '#/modules/riders/db/schema'
import type {
  RiderDirectory,
  RiderFile,
  RiderOuting,
} from '#/modules/riders/lib/rider-directory-view'
import { isUuid } from '#/modules/riders/lib/quantities'
import { riderNotFound } from '#/modules/riders/services/riders'
import { routes } from '#/modules/routes/db/schema'
import { pickWarehouse } from '#/modules/warehouses/lib/warehouse-choice'
import { listWarehouses } from '#/modules/warehouses/services/warehouses'

export const riderFileLimit = 20

/** Riders with an open sale assignment, and with a delivery stop still due. */
async function ridersOut(riderIds: Array<string>) {
  const [sales, deliveries] = await Promise.all([
    db
      .select({ riderId: riderAssignments.riderId })
      .from(riderAssignments)
      .where(
        and(
          inArray(riderAssignments.riderId, riderIds),
          eq(riderAssignments.status, 'En ruta'),
        ),
      ),
    // Same rule as `hasActiveOuting`, for many riders at once.
    db
      .selectDistinct({ riderId: deliveryPlanRuns.riderId })
      .from(deliveryPlanStops)
      .innerJoin(
        deliveryPlanRuns,
        eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
      )
      .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
      .where(
        and(
          inArray(deliveryPlanRuns.riderId, riderIds),
          eq(deliveryPlans.status, 'Confirmado'),
          eq(deliveryPlanStops.status, 'Pendiente'),
          lte(deliveryPlans.deliveryDate, businessDate()),
        ),
      ),
  ])
  return {
    sale: new Set(sales.map((row) => row.riderId)),
    delivery: new Set(deliveries.map((row) => row.riderId)),
  }
}

/** The selected warehouse (or the first operable one) with its riders. */
export async function getRiderDirectory(
  actor: Actor,
  warehouseId?: string,
  cookieId?: string | null,
): Promise<RiderDirectory> {
  const warehouses = (await listWarehouses(actor)).filter(({ id }) =>
    can(actor, 'warehouse.operate', id),
  )
  const selected = pickWarehouse(warehouses, {
    requestedId: warehouseId,
    cookieId,
  })
  if (!selected) {
    return {
      selectedId: null,
      canManageRiders: false,
      canGrantRiderAccess: false,
      riders: [],
    }
  }
  const canGrantRiderAccess = can(actor, 'warehouse.manage', selected.id)
  const rows = await db
    .select({
      id: riders.id,
      name: riders.name,
      phone: riders.phone,
      active: riders.active,
      userId: riders.userId,
      username: user.username,
    })
    .from(riders)
    .leftJoin(user, eq(user.id, riders.userId))
    .where(eq(riders.warehouseId, selected.id))
    .orderBy(asc(riders.name), asc(riders.id))
  const ids = rows.map((row) => row.id)
  const [usual, out] = await Promise.all([
    db
      .select({
        id: routes.id,
        name: routes.name,
        riderId: routes.defaultRiderId,
      })
      .from(routes)
      .where(
        and(
          eq(routes.warehouseId, selected.id),
          eq(routes.active, true),
          inArray(routes.defaultRiderId, ids),
        ),
      )
      .orderBy(asc(routes.name)),
    ridersOut(ids),
  ])
  return {
    selectedId: selected.id,
    canManageRiders: can(actor, 'riders.manage'),
    canGrantRiderAccess,
    riders: rows.map(({ userId, username, ...rider }) => ({
      ...rider,
      hasAccess: userId !== null,
      username: canGrantRiderAccess ? username : null,
      routes: usual
        .filter((route) => route.riderId === rider.id)
        .map(({ id, name }) => ({ id, name })),
      out: {
        sale: out.sale.has(rider.id),
        delivery: out.delivery.has(rider.id),
      },
    })),
  }
}

async function saleOutings(riderId: string): Promise<Array<RiderOuting>> {
  const rows = await db
    .select({
      id: riderAssignments.id,
      at: riderAssignments.createdAt,
      status: riderAssignments.status,
      routeName: routes.name,
      differenceCents: riderAssignments.differenceCents,
    })
    .from(riderAssignments)
    .leftJoin(routes, eq(routes.id, riderAssignments.routeId))
    .where(eq(riderAssignments.riderId, riderId))
    .orderBy(desc(riderAssignments.createdAt), asc(riderAssignments.id))
    .limit(riderFileLimit)
  return rows.map((row) => ({
    ...row,
    kind: 'sale',
    date: businessDate(row.at),
  }))
}

async function deliveryOutings(riderId: string): Promise<Array<RiderOuting>> {
  const runs = await db
    .select({
      id: deliveryPlanRuns.id,
      date: deliveryPlans.deliveryDate,
      at: deliveryPlans.createdAt,
    })
    .from(deliveryPlanRuns)
    .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
    .where(
      and(
        eq(deliveryPlanRuns.riderId, riderId),
        eq(deliveryPlans.status, 'Confirmado'),
      ),
    )
    .orderBy(desc(deliveryPlans.deliveryDate), asc(deliveryPlanRuns.id))
    .limit(riderFileLimit)
  if (!runs.length) return []
  const stops = await db
    .select({
      runId: deliveryPlanStops.runId,
      status: deliveryPlanStops.status,
      totalCents: orders.totalCents,
      cashReportedCents: deliveryPlanStops.cashReportedCents,
      settledAt: deliveryPlanStops.settledAt,
    })
    .from(deliveryPlanStops)
    .innerJoin(orders, eq(orders.id, deliveryPlanStops.orderId))
    .where(
      inArray(
        deliveryPlanStops.runId,
        runs.map((run) => run.id),
      ),
    )
  return runs.map((run) => ({
    ...run,
    kind: 'delivery',
    summary: runSummary(stops.filter((stop) => stop.runId === run.id)),
  }))
}

/** The rider and their latest outings of both kinds, newest first. */
export async function getRiderFile(
  actor: Actor,
  riderId: string,
): Promise<RiderFile> {
  if (!isUuid(riderId)) throw riderNotFound()
  const rider = (
    await db
      .select({
        id: riders.id,
        name: riders.name,
        warehouseId: riders.warehouseId,
      })
      .from(riders)
      .where(eq(riders.id, riderId))
  ).at(0)
  if (!rider) throw riderNotFound()
  authorize(actor, 'warehouse.operate', rider.warehouseId)
  const [sales, deliveries] = await Promise.all([
    saleOutings(riderId),
    deliveryOutings(riderId),
  ])
  const outings = [...sales, ...deliveries]
    .sort(
      (a, b) => b.date.localeCompare(a.date) || b.at.getTime() - a.at.getTime(),
    )
    .slice(0, riderFileLimit)
  return {
    rider: { id: rider.id, name: rider.name },
    today: businessDate(),
    outings,
  }
}
