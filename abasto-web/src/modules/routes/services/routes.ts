import { and, asc, desc, eq } from 'drizzle-orm'
import { db } from '#/db'
import { isUniqueViolation } from '#/db/errors'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { requireWarehouse } from '#/modules/inventory/services/stock-ledger'
import { riders } from '#/modules/riders/db/schema'
import { isUuid } from '#/modules/riders/lib/quantities'
import { routePoints, routes } from '#/modules/routes/db/schema'
import { isRouteColor, nextRouteColor } from '#/modules/routes/lib/route-colors'

export type Route = typeof routes.$inferSelect
export type RoutePoint = typeof routePoints.$inferSelect
export type RouteDetail = Route & { points: RoutePoint[] }
export type PointInput = { latitude: number; longitude: number; label?: string }

export const MAX_POINTS = 100

export const routeNotFound = () =>
  new AppError('not_found', 'No encontramos ese recorrido.')

const duplicateName = () =>
  new AppError('conflict', 'Ya hay un recorrido con ese nombre en el almacén.')

function cleanName(name: string) {
  const clean = name.trim()
  if (!clean) throw new AppError('invalid', 'Escribe el nombre del recorrido.')
  return clean
}

function checkColor(color: string) {
  if (!isRouteColor(color))
    throw new AppError('invalid', 'Elige un color de la paleta.')
}

function requireWarehouseId(id: string) {
  if (!isUuid(id))
    throw new AppError('not_found', 'No encontramos ese almacén.')
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/** The default rider must be an active rider of the route's warehouse. */
async function checkRider(tx: Tx, warehouseId: string, riderId: string) {
  const invalid = () =>
    new AppError('invalid', 'Elige un repartidor activo de este almacén.')
  if (!isUuid(riderId)) throw invalid()
  const rider = (
    await tx.select().from(riders).where(eq(riders.id, riderId))
  ).at(0)
  if (!rider || rider.warehouseId !== warehouseId || !rider.active)
    throw invalid()
}

/** Locks a route row and authorizes the actor for its warehouse. */
export async function lockRoute(tx: Tx, actor: Actor, routeId: string) {
  if (!isUuid(routeId)) throw routeNotFound()
  const route = (
    await tx.select().from(routes).where(eq(routes.id, routeId)).for('update')
  ).at(0)
  if (!route) throw routeNotFound()
  authorize(actor, 'warehouse.operate', route.warehouseId)
  return route
}

export async function createRoute(
  actor: Actor,
  input: {
    warehouseId: string
    name: string
    color?: string
    defaultRiderId?: string | null
  },
): Promise<Route> {
  requireWarehouseId(input.warehouseId)
  authorize(actor, 'warehouse.operate', input.warehouseId)
  const name = cleanName(input.name)
  if (input.color !== undefined) checkColor(input.color)
  try {
    return await db.transaction(async (tx) => {
      await requireWarehouse(tx, input.warehouseId)
      if (input.defaultRiderId)
        await checkRider(tx, input.warehouseId, input.defaultRiderId)
      const color =
        input.color ??
        nextRouteColor(
          (
            await tx
              .select({ color: routes.color })
              .from(routes)
              .where(
                and(
                  eq(routes.warehouseId, input.warehouseId),
                  eq(routes.active, true),
                ),
              )
          ).map((row) => row.color),
        )
      const [route] = await tx
        .insert(routes)
        .values({
          warehouseId: input.warehouseId,
          name,
          color,
          defaultRiderId: input.defaultRiderId ?? null,
          createdBy: actor.userId,
        })
        .returning()
      return route
    })
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName()
    throw error
  }
}

export async function updateRoute(
  actor: Actor,
  input: {
    routeId: string
    name?: string
    color?: string
    defaultRiderId?: string | null
  },
): Promise<Route> {
  if (input.color !== undefined) checkColor(input.color)
  try {
    return await db.transaction(async (tx) => {
      const route = await lockRoute(tx, actor, input.routeId)
      const changes: Partial<typeof routes.$inferInsert> = {
        updatedAt: new Date(),
      }
      if (input.name !== undefined) changes.name = cleanName(input.name)
      if (input.color !== undefined) changes.color = input.color
      if (input.defaultRiderId !== undefined) {
        if (input.defaultRiderId)
          await checkRider(tx, route.warehouseId, input.defaultRiderId)
        changes.defaultRiderId = input.defaultRiderId
      }
      const [updated] = await tx
        .update(routes)
        .set(changes)
        .where(eq(routes.id, route.id))
        .returning()
      return updated
    })
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName()
    throw error
  }
}

/** Archives (or restores) a route; its points and path are kept. */
export async function setRouteActive(
  actor: Actor,
  input: { routeId: string; active: boolean },
): Promise<Route> {
  return db.transaction(async (tx) => {
    const route = await lockRoute(tx, actor, input.routeId)
    const [updated] = await tx
      .update(routes)
      .set({ active: input.active, updatedAt: new Date() })
      .where(eq(routes.id, route.id))
      .returning()
    return updated
  })
}

export const archiveRoute = (actor: Actor, input: { routeId: string }) =>
  setRouteActive(actor, { routeId: input.routeId, active: false })

/** Routes of a warehouse: active first, then by name. */
export async function listRoutes(
  actor: Actor,
  input: { warehouseId: string; includeArchived?: boolean },
): Promise<Route[]> {
  requireWarehouseId(input.warehouseId)
  authorize(actor, 'warehouse.operate', input.warehouseId)
  return db
    .select()
    .from(routes)
    .where(
      input.includeArchived
        ? eq(routes.warehouseId, input.warehouseId)
        : and(
            eq(routes.warehouseId, input.warehouseId),
            eq(routes.active, true),
          ),
    )
    .orderBy(desc(routes.active), asc(routes.name), asc(routes.id))
}

export async function getRoute(
  actor: Actor,
  input: { routeId: string },
): Promise<RouteDetail> {
  if (!isUuid(input.routeId)) throw routeNotFound()
  const route = (
    await db.select().from(routes).where(eq(routes.id, input.routeId))
  ).at(0)
  if (!route) throw routeNotFound()
  authorize(actor, 'warehouse.operate', route.warehouseId)
  const points = await db
    .select()
    .from(routePoints)
    .where(eq(routePoints.routeId, route.id))
    .orderBy(asc(routePoints.position))
  return { ...route, points }
}

function cleanPoints(points: PointInput[]) {
  if (points.length > MAX_POINTS)
    throw new AppError(
      'invalid',
      `Un recorrido admite hasta ${MAX_POINTS} puntos.`,
    )
  return points.map((point) => {
    const { latitude, longitude } = point
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    )
      throw new AppError('invalid', 'Hay un punto con coordenadas inválidas.')
    return { latitude, longitude, label: (point.label ?? '').trim() }
  })
}

/** Writes the full ordered list; shared by the point save and the optimizer. */
export async function writePoints(
  tx: Tx,
  routeId: string,
  points: ReturnType<typeof cleanPoints>,
) {
  await tx.delete(routePoints).where(eq(routePoints.routeId, routeId))
  if (!points.length) return []
  return tx
    .insert(routePoints)
    .values(points.map((point, position) => ({ routeId, position, ...point })))
    .returning()
}

/** Replaces the whole ordered point list and invalidates the stored path. */
export async function saveRoutePoints(
  actor: Actor,
  input: { routeId: string; points: PointInput[] },
): Promise<RouteDetail> {
  const points = cleanPoints(input.points)
  return db.transaction(async (tx) => {
    const route = await lockRoute(tx, actor, input.routeId)
    const saved = await writePoints(tx, route.id, points)
    const [updated] = await tx
      .update(routes)
      .set({
        geometry: null,
        distanceKm: null,
        durationMin: null,
        computedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(routes.id, route.id))
      .returning()
    return {
      ...updated,
      points: saved.sort((a, b) => a.position - b.position),
    }
  })
}
