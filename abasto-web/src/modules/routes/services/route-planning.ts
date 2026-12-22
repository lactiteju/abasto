import { asc, eq } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import type { Actor } from '#/modules/access/lib/policy'
import { routePoints, routes } from '#/modules/routes/db/schema'
import { lockRoute, writePoints } from '#/modules/routes/services/routes'
import type { RouteDetail } from '#/modules/routes/services/routes'
import {
  RoutingError,
  createOsrmProvider,
} from '#/modules/routes/services/routing'
import type {
  RoutePath,
  RoutingProvider,
} from '#/modules/routes/services/routing'
import { warehouses } from '#/modules/warehouses/db/schema'

const routingMessages: Record<RoutingError['code'], string> = {
  NOT_CONFIGURED: 'El servicio de rutas no está configurado.',
  TIMEOUT: 'El servicio de rutas tardó demasiado. Intenta de nuevo.',
  NO_ROUTE: 'No hay camino entre algunos de los puntos.',
  NO_TRIP: 'No se pudo calcular una ruta con esos puntos.',
  INVALID_INPUT: 'Algún punto tiene coordenadas inválidas.',
  REQUEST_FAILED:
    'No pudimos calcular la ruta. Intenta de nuevo en un momento.',
  UNAVAILABLE: 'El servicio de rutas no está disponible.',
}

/** Maps provider failures to user-facing errors; anything else is a bug. */
export async function withRouting<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof RoutingError)
      throw new AppError(
        error.code === 'INVALID_INPUT' || error.code === 'NO_ROUTE'
          ? 'invalid'
          : 'conflict',
        routingMessages[error.code],
      )
    throw error
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function warehouseStart(tx: Tx, warehouseId: string) {
  const warehouse = (
    await tx.select().from(warehouses).where(eq(warehouses.id, warehouseId))
  ).at(0)
  if (!warehouse) throw new AppError('not_found', 'No encontramos ese almacén.')
  if (warehouse.latitude === null || warehouse.longitude === null)
    throw new AppError(
      'invalid',
      'Define la ubicación del almacén antes de calcular rutas.',
    )
  return { latitude: warehouse.latitude, longitude: warehouse.longitude }
}

async function storePath(tx: Tx, routeId: string, path: RoutePath) {
  const [updated] = await tx
    .update(routes)
    .set({
      geometry: path.geometry,
      distanceKm: path.distanceKm,
      durationMin: path.durationMin,
      computedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(routes.id, routeId))
    .returning()
  return updated
}

async function currentPoints(tx: Tx, routeId: string) {
  return tx
    .select()
    .from(routePoints)
    .where(eq(routePoints.routeId, routeId))
    .orderBy(asc(routePoints.position))
}

const needPoints = () =>
  new AppError('invalid', 'Agrega al menos un punto al recorrido.')

/**
 * Lets the provider pick the fastest round-trip order from the warehouse,
 * reorders the points accordingly and stores the path.
 */
export async function optimizeRoute(
  actor: Actor,
  input: { routeId: string },
  provider: RoutingProvider = createOsrmProvider(),
): Promise<RouteDetail> {
  return db.transaction(async (tx) => {
    const route = await lockRoute(tx, actor, input.routeId)
    const start = await warehouseStart(tx, route.warehouseId)
    const points = await currentPoints(tx, route.id)
    if (!points.length) throw needPoints()
    const result = await withRouting(() => provider.optimize(start, points))
    const seen = new Set(result.order)
    if (
      result.order.length !== points.length ||
      seen.size !== points.length ||
      result.order.some((i) => !Number.isInteger(i) || !points[i])
    )
      throw new AppError('conflict', routingMessages.NO_TRIP)
    // Positions are unique per route: clear, then re-insert in the new order.
    const reordered = await writePoints(
      tx,
      route.id,
      result.order.map((i) => ({
        latitude: points[i].latitude,
        longitude: points[i].longitude,
        label: points[i].label,
      })),
    )
    const updated = await storePath(tx, route.id, result)
    return {
      ...updated,
      points: reordered.sort((a, b) => a.position - b.position),
    }
  })
}

/** Keeps the user's order and recomputes the road path through it. */
export async function recomputeInOrder(
  actor: Actor,
  input: { routeId: string },
  provider: RoutingProvider = createOsrmProvider(),
): Promise<RouteDetail> {
  return db.transaction(async (tx) => {
    const route = await lockRoute(tx, actor, input.routeId)
    const start = await warehouseStart(tx, route.warehouseId)
    const points = await currentPoints(tx, route.id)
    if (!points.length) throw needPoints()
    const path = await withRouting(() => provider.follow(start, points))
    const updated = await storePath(tx, route.id, path)
    return { ...updated, points }
  })
}
