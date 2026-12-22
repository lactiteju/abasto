/**
 * What a signed-in rider sees and does during an outing (mobile API):
 * - model A (normal route): the rider's open assignment "En ruta" with its
 *   route (path, points) and the points marked visited;
 * - model B (delivery orders): the rider's confirmed runs of today, plus older
 *   ones that still have pending stops, with their stops in order;
 * - GPS fixes, accepted only while an outing is active, kept 7 days.
 * A rider only ever reads and marks their own rows. Stop marks reuse the
 * stop-mark services with the rider actor (they never post cash).
 */
import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { customers } from '#/modules/customers/db/schema'
import {
  deliveryPlanRuns,
  deliveryPlanStops,
  deliveryPlans,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import { effectiveMarkedAt } from '#/modules/deliveries/lib/stop-marks'
import {
  markStopDelivered,
  markStopFailed,
} from '#/modules/deliveries/services/stop-marks'
import type {
  MarkDeliveredInput,
  MarkFailedInput,
  StopMarkResult,
} from '#/modules/deliveries/services/stop-marks'
import { presentations, products } from '#/modules/catalog/db/schema'
import { orderLines, orders } from '#/modules/orders/db/schema'
import { businessDate, now } from '#/modules/orders/services/clock'
import {
  riderAssignments,
  riderLocations,
  routePointVisits,
} from '#/modules/riders/db/schema'
import { isUuid } from '#/modules/riders/lib/quantities'
import type { SignedRider } from '#/modules/riders/services/rider-access'
import { routePoints, routes } from '#/modules/routes/db/schema'
import type { StoredGeometry } from '#/modules/routes/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

export const locationRetentionDays = 7
export const locationBatchMax = 100
/** Fixes are still accepted this long after the last stop mark (offline tail). */
export const locationGraceMinutes = 30

type WarehousePin = {
  name: string
  latitude: number | null
  longitude: number | null
}

export type RoutePointView = {
  id: string
  position: number
  latitude: number
  longitude: number
  label: string
  visited: boolean
  visitedAt: Date | null
}

export type RouteOuting = {
  assignmentId: string
  startedAt: Date
  route: {
    id: string
    name: string
    color: string
    path: StoredGeometry | null
    distanceKm: number | null
    durationMin: number | null
    points: Array<RoutePointView>
  } | null
  warehouse: WarehousePin
}

export type StopLine = {
  productName: string
  presentationName: string
  quantity: number
}

export type StopView = {
  id: string
  position: number
  status: 'Pendiente' | 'Entregado' | 'No entregado'
  orderId: string
  customerName: string
  address: string
  references: string
  phone: string
  latitude: number
  longitude: number
  totalCents: number
  cashTenderedCents: number | null
  cashReportedCents: number | null
  reason: string | null
  markedAt: Date | null
  /** Products to hand over at the stop. */
  lines: Array<StopLine>
}

export type RunOuting = {
  runId: string
  date: string
  color: string
  path: StoredGeometry | null
  distanceKm: number | null
  durationMin: number | null
  stops: Array<StopView>
  warehouse: WarehousePin
}

export type RiderToday = {
  date: string
  serverTime: Date
  route: RouteOuting | null
  runs: Array<RunOuting>
  active: boolean
}

const noOuting = () =>
  new AppError('conflict', 'No tienes un recorrido activo.')

async function warehousePin(warehouseId: string): Promise<WarehousePin> {
  const row = (
    await db
      .select({
        name: warehouses.name,
        latitude: warehouses.latitude,
        longitude: warehouses.longitude,
      })
      .from(warehouses)
      .where(eq(warehouses.id, warehouseId))
  ).at(0)
  return row ?? { name: '', latitude: null, longitude: null }
}

/** The rider's open assignment ("En ruta"), if any. */
async function openAssignment(riderId: string) {
  return (
    await db
      .select({
        id: riderAssignments.id,
        createdAt: riderAssignments.createdAt,
        routeId: riderAssignments.routeId,
      })
      .from(riderAssignments)
      .where(
        and(
          eq(riderAssignments.riderId, riderId),
          eq(riderAssignments.status, 'En ruta'),
        ),
      )
  ).at(0)
}

async function readRouteOuting(
  rider: SignedRider,
  warehouse: WarehousePin,
): Promise<RouteOuting | null> {
  const assignment = await openAssignment(rider.riderId)
  if (!assignment) return null
  let route: RouteOuting['route'] = null
  if (assignment.routeId) {
    const head = (
      await db.select().from(routes).where(eq(routes.id, assignment.routeId))
    ).at(0)
    if (head) {
      const [points, visits] = await Promise.all([
        db
          .select()
          .from(routePoints)
          .where(eq(routePoints.routeId, head.id))
          .orderBy(asc(routePoints.position)),
        db
          .select({
            pointId: routePointVisits.pointId,
            visitedAt: routePointVisits.visitedAt,
          })
          .from(routePointVisits)
          .where(eq(routePointVisits.assignmentId, assignment.id)),
      ])
      const visitedAt = new Map(visits.map((v) => [v.pointId, v.visitedAt]))
      route = {
        id: head.id,
        name: head.name,
        color: head.color,
        path: head.geometry,
        distanceKm: head.distanceKm,
        durationMin: head.durationMin,
        points: points.map((point) => ({
          id: point.id,
          position: point.position,
          latitude: point.latitude,
          longitude: point.longitude,
          label: point.label,
          visited: visitedAt.has(point.id),
          visitedAt: visitedAt.get(point.id) ?? null,
        })),
      }
    }
  }
  return {
    assignmentId: assignment.id,
    startedAt: assignment.createdAt,
    route,
    warehouse,
  }
}

/** Products of each order, by product name and larger presentations first. */
async function readStopLines(
  orderIds: ReadonlyArray<string>,
): Promise<Map<string, Array<StopLine>>> {
  const byOrder = new Map<string, Array<StopLine>>()
  if (!orderIds.length) return byOrder
  const rows = await db
    .select({
      orderId: orderLines.orderId,
      productName: products.name,
      presentationName: presentations.name,
      quantity: orderLines.quantity,
    })
    .from(orderLines)
    .innerJoin(products, eq(products.id, orderLines.productId))
    .innerJoin(presentations, eq(presentations.id, orderLines.presentationId))
    .where(inArray(orderLines.orderId, [...orderIds]))
    .orderBy(asc(products.name), desc(presentations.factor), asc(orderLines.id))
  for (const { orderId, ...line } of rows) {
    const lines = byOrder.get(orderId)
    if (lines) lines.push(line)
    else byOrder.set(orderId, [line])
  }
  return byOrder
}

async function readRuns(
  rider: SignedRider,
  today: string,
  warehouse: WarehousePin,
): Promise<Array<RunOuting>> {
  const heads = await db
    .select({
      runId: deliveryPlanRuns.id,
      date: deliveryPlans.deliveryDate,
      color: deliveryPlanRuns.color,
      path: deliveryPlanRuns.geometry,
      distanceKm: deliveryPlanRuns.distanceKm,
      durationMin: deliveryPlanRuns.durationMin,
    })
    .from(deliveryPlanRuns)
    .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
    .where(
      and(
        eq(deliveryPlanRuns.riderId, rider.riderId),
        eq(deliveryPlans.status, 'Confirmado'),
        lte(deliveryPlans.deliveryDate, today),
      ),
    )
    .orderBy(asc(deliveryPlans.deliveryDate))
  if (!heads.length) return []
  const stops = await db
    .select({
      id: deliveryPlanStops.id,
      runId: deliveryPlanStops.runId,
      position: deliveryPlanStops.position,
      status: deliveryPlanStops.status,
      orderId: deliveryPlanStops.orderId,
      customerName: customers.name,
      address: orderDeliveries.address,
      references: orderDeliveries.references,
      phone: orderDeliveries.phone,
      latitude: orderDeliveries.latitude,
      longitude: orderDeliveries.longitude,
      totalCents: orders.totalCents,
      cashTenderedCents: orderDeliveries.cashTenderedCents,
      cashReportedCents: deliveryPlanStops.cashReportedCents,
      reason: deliveryPlanStops.reason,
      markedAt: deliveryPlanStops.markedAt,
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
        heads.map((head) => head.runId),
      ),
    )
    .orderBy(asc(deliveryPlanStops.position))
  const lines = await readStopLines(stops.map((stop) => stop.orderId))
  const runs = heads.map((head) => ({
    ...head,
    warehouse,
    stops: stops
      .filter((stop) => stop.runId === head.runId)
      .map(({ runId: _runId, ...stop }) => ({
        ...stop,
        lines: lines.get(stop.orderId) ?? [],
      })),
  }))
  // Today's runs always show (even finished); older ones only while open.
  return runs.filter(
    (run) =>
      run.date === today ||
      run.stops.some((stop) => stop.status === 'Pendiente'),
  )
}

/** The rider's outing for today: model A assignment and model B runs. */
export async function getRiderToday(rider: SignedRider): Promise<RiderToday> {
  const stamp = now()
  const today = businessDate(stamp)
  const warehouse = await warehousePin(rider.warehouseId)
  const [route, runs] = await Promise.all([
    readRouteOuting(rider, warehouse),
    readRuns(rider, today, warehouse),
  ])
  const active =
    route !== null ||
    runs.some((run) => run.stops.some((stop) => stop.status === 'Pendiente'))
  return { date: today, serverTime: stamp, route, runs, active }
}

/** Whether the rider has an open assignment or a pending stop in a confirmed run. */
export async function hasActiveOuting(riderId: string): Promise<boolean> {
  if (await openAssignment(riderId)) return true
  const pending = (
    await db
      .select({ id: deliveryPlanStops.id })
      .from(deliveryPlanStops)
      .innerJoin(
        deliveryPlanRuns,
        eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
      )
      .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
      .where(
        and(
          eq(deliveryPlanRuns.riderId, riderId),
          eq(deliveryPlans.status, 'Confirmado'),
          eq(deliveryPlanStops.status, 'Pendiente'),
          lte(deliveryPlans.deliveryDate, businessDate()),
        ),
      )
      .limit(1)
  ).at(0)
  return pending !== undefined
}

/** Whether the rider marked a stop of a confirmed run within the grace window. */
async function markedWithinGrace(riderId: string): Promise<boolean> {
  const since = new Date(now().getTime() - locationGraceMinutes * 60_000)
  const recent = (
    await db
      .select({ id: deliveryPlanStops.id })
      .from(deliveryPlanStops)
      .innerJoin(
        deliveryPlanRuns,
        eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
      )
      .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
      .where(
        and(
          eq(deliveryPlanRuns.riderId, riderId),
          eq(deliveryPlans.status, 'Confirmado'),
          gte(deliveryPlanStops.markedAt, since),
        ),
      )
      .limit(1)
  ).at(0)
  return recent !== undefined
}

/** Marks a stop of the rider's own run delivered (cash is only declared). */
export function markStopAsRider(
  rider: SignedRider,
  input: MarkDeliveredInput,
): Promise<StopMarkResult> {
  return markStopDelivered(
    { kind: 'rider', riderId: rider.riderId, userId: rider.userId },
    input,
  )
}

/** Marks a stop of the rider's own run not delivered; it is always rescheduled. */
export function failStopAsRider(
  rider: SignedRider,
  input: Omit<MarkFailedInput, 'action'>,
): Promise<StopMarkResult> {
  return markStopFailed(
    { kind: 'rider', riderId: rider.riderId, userId: rider.userId },
    { ...input, action: 'Reprogramar' },
  )
}

export type VisitResult = {
  pointId: string
  visitedAt: Date
  replayed: boolean
}

/** Marks a point of the open assignment's route visited (idempotent). */
export async function visitRoutePoint(
  rider: SignedRider,
  input: { pointId: string; markId: string; visitedAt?: Date | null },
): Promise<VisitResult> {
  const notFound = () => new AppError('not_found', 'No encontramos ese punto.')
  if (!isUuid(input.pointId)) throw notFound()
  const markId = input.markId.trim()
  if (!markId || markId.length > 100) {
    throw new AppError('invalid', 'La marca no es válida.')
  }
  const assignment = await openAssignment(rider.riderId)
  if (!assignment?.routeId) throw noOuting()
  const point = (
    await db
      .select({ id: routePoints.id })
      .from(routePoints)
      .where(
        and(
          eq(routePoints.id, input.pointId),
          eq(routePoints.routeId, assignment.routeId),
        ),
      )
  ).at(0)
  if (!point) throw notFound()
  const visitedAt = effectiveMarkedAt(input.visitedAt, now())
  const created = (
    await db
      .insert(routePointVisits)
      .values({
        assignmentId: assignment.id,
        pointId: point.id,
        visitedAt,
        markId,
      })
      .onConflictDoNothing()
      .returning({ visitedAt: routePointVisits.visitedAt })
  ).at(0)
  if (created) {
    return { pointId: point.id, visitedAt: created.visitedAt, replayed: false }
  }
  const existing = (
    await db
      .select({ visitedAt: routePointVisits.visitedAt })
      .from(routePointVisits)
      .where(
        and(
          eq(routePointVisits.assignmentId, assignment.id),
          eq(routePointVisits.pointId, point.id),
        ),
      )
  ).at(0)
  // Visiting is one-way: a second mark (same or other id) replays the first.
  return {
    pointId: point.id,
    visitedAt: existing?.visitedAt ?? visitedAt,
    replayed: true,
  }
}

export type LocationFix = {
  latitude: number
  longitude: number
  accuracy?: number | null
  recordedAt: Date
}

/**
 * Stores a batch of fixes of the rider while an outing is active, or within
 * `locationGraceMinutes` of its last stop mark (the phone may upload late). Fixes from
 * the future are clamped to the server time; fixes older than the retention
 * window are dropped. Returns how many were stored. Old rows of the rider are
 * deleted on every call (indexed by rider and time).
 */
export async function recordRiderLocations(
  rider: SignedRider,
  fixes: ReadonlyArray<LocationFix>,
): Promise<{ accepted: number }> {
  if (!fixes.length || fixes.length > locationBatchMax) {
    throw new AppError(
      'invalid',
      `Envía entre 1 y ${locationBatchMax} ubicaciones.`,
    )
  }
  if (
    !(await hasActiveOuting(rider.riderId)) &&
    !(await markedWithinGrace(rider.riderId))
  ) {
    throw noOuting()
  }
  const stamp = now()
  const oldest = new Date(stamp.getTime() - locationRetentionDays * 86_400_000)
  const rows = fixes
    .map((fix) => ({
      riderId: rider.riderId,
      latitude: fix.latitude,
      longitude: fix.longitude,
      accuracy: fix.accuracy ?? null,
      recordedAt: effectiveMarkedAt(fix.recordedAt, stamp),
      receivedAt: stamp,
    }))
    .filter((row) => row.recordedAt >= oldest)
  await db.transaction(async (tx) => {
    if (rows.length) await tx.insert(riderLocations).values(rows)
    await tx
      .delete(riderLocations)
      .where(
        and(
          eq(riderLocations.riderId, rider.riderId),
          lt(riderLocations.recordedAt, oldest),
        ),
      )
  })
  return { accepted: rows.length }
}

/** Latest fix of each rider (for live tracking in the web). */
export async function latestRiderLocations(riderIds: ReadonlyArray<string>) {
  if (!riderIds.length) return []
  return db
    .selectDistinctOn([riderLocations.riderId], {
      riderId: riderLocations.riderId,
      latitude: riderLocations.latitude,
      longitude: riderLocations.longitude,
      accuracy: riderLocations.accuracy,
      recordedAt: riderLocations.recordedAt,
    })
    .from(riderLocations)
    .where(inArray(riderLocations.riderId, [...riderIds]))
    .orderBy(riderLocations.riderId, sql`${riderLocations.recordedAt} desc`)
}
