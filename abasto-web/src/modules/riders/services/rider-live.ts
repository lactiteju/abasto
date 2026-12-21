/**
 * Live tracking for the web console: the latest GPS fix of each rider (with a
 * heading derived from the previous fixes) and the routes of the riders on a
 * normal outing (model A). Read only; staff of the warehouse.
 */
import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { now } from '#/modules/orders/services/clock'
import {
  riderAssignments,
  riderLocations,
  riders,
  routePointVisits,
} from '#/modules/riders/db/schema'
import { headingFrom } from '#/modules/riders/lib/live-position'
import { isUuid } from '#/modules/riders/lib/quantities'
import { latestRiderLocations } from '#/modules/riders/services/rider-outing'
import { routePoints, routes } from '#/modules/routes/db/schema'
import type { StoredGeometry } from '#/modules/routes/db/schema'

/** Recent fixes looked at to derive the heading. */
const headingWindowMinutes = 30
const maxRiders = 50

export type LivePosition = {
  riderId: string
  latitude: number
  longitude: number
  accuracy: number | null
  recordedAt: Date
  /** Compass degrees (0 = north), null when the rider has not moved enough. */
  heading: number | null
}

function requireWarehouse(warehouseId: string) {
  if (!isUuid(warehouseId)) {
    throw new AppError('not_found', 'No encontramos ese almacén.')
  }
}

/** Latest fix of the given riders of the warehouse; riders without fixes are left out. */
export async function getLivePositions(
  actor: Actor,
  input: { warehouseId: string; riderIds: ReadonlyArray<string> },
): Promise<LivePosition[]> {
  requireWarehouse(input.warehouseId)
  authorize(actor, 'warehouse.operate', input.warehouseId)
  const wanted = input.riderIds.filter(isUuid).slice(0, maxRiders)
  if (!wanted.length) return []
  const own = await db
    .select({ id: riders.id })
    .from(riders)
    .where(
      and(
        eq(riders.warehouseId, input.warehouseId),
        inArray(riders.id, wanted),
      ),
    )
  const ids = own.map(({ id }) => id)
  const latest = await latestRiderLocations(ids)
  if (!latest.length) return []
  const since = new Date(now().getTime() - headingWindowMinutes * 60_000)
  const recent = await db
    .select({
      riderId: riderLocations.riderId,
      latitude: riderLocations.latitude,
      longitude: riderLocations.longitude,
      recordedAt: riderLocations.recordedAt,
    })
    .from(riderLocations)
    .where(
      and(
        inArray(
          riderLocations.riderId,
          latest.map((fix) => fix.riderId),
        ),
        gte(riderLocations.recordedAt, since),
      ),
    )
    .orderBy(desc(riderLocations.recordedAt))
    .limit(ids.length * 40)
  return latest.map((fix) => ({
    ...fix,
    heading: headingFrom(
      fix,
      recent.filter((other) => other.riderId === fix.riderId),
    ),
  }))
}

export type LiveRoute = {
  assignmentId: string
  riderId: string
  riderName: string
  startedAt: Date
  route: {
    id: string
    name: string
    color: string
    path: StoredGeometry | null
    points: Array<{
      id: string
      latitude: number
      longitude: number
      label: string
      visited: boolean
    }>
  } | null
}

/** Riders of the warehouse out on a normal route ("En ruta"), with their route. */
export async function listLiveRoutes(
  actor: Actor,
  input: { warehouseId: string },
): Promise<LiveRoute[]> {
  requireWarehouse(input.warehouseId)
  authorize(actor, 'warehouse.operate', input.warehouseId)
  const open = await db
    .select({
      assignmentId: riderAssignments.id,
      riderId: riderAssignments.riderId,
      riderName: riders.name,
      startedAt: riderAssignments.createdAt,
      routeId: riderAssignments.routeId,
    })
    .from(riderAssignments)
    .innerJoin(riders, eq(riders.id, riderAssignments.riderId))
    .where(
      and(
        eq(riderAssignments.warehouseId, input.warehouseId),
        eq(riderAssignments.status, 'En ruta'),
      ),
    )
    .orderBy(asc(riders.name))
  if (!open.length) return []
  const routeIds = open.flatMap(({ routeId }) => (routeId ? [routeId] : []))
  const [heads, points, visits] = routeIds.length
    ? await Promise.all([
        db.select().from(routes).where(inArray(routes.id, routeIds)),
        db
          .select()
          .from(routePoints)
          .where(inArray(routePoints.routeId, routeIds))
          .orderBy(asc(routePoints.position)),
        db
          .select({
            assignmentId: routePointVisits.assignmentId,
            pointId: routePointVisits.pointId,
          })
          .from(routePointVisits)
          .where(
            inArray(
              routePointVisits.assignmentId,
              open.map(({ assignmentId }) => assignmentId),
            ),
          ),
      ])
    : [[], [], []]
  return open.map((assignment) => {
    const head = heads.find(({ id }) => id === assignment.routeId)
    const visited = new Set(
      visits
        .filter(({ assignmentId }) => assignmentId === assignment.assignmentId)
        .map(({ pointId }) => pointId),
    )
    return {
      assignmentId: assignment.assignmentId,
      riderId: assignment.riderId,
      riderName: assignment.riderName,
      startedAt: assignment.startedAt,
      route: head
        ? {
            id: head.id,
            name: head.name,
            color: head.color,
            path: head.geometry,
            points: points
              .filter(({ routeId }) => routeId === head.id)
              .map((point) => ({
                id: point.id,
                latitude: point.latitude,
                longitude: point.longitude,
                label: point.label,
                visited: visited.has(point.id),
              })),
          }
        : null,
    }
  })
}
