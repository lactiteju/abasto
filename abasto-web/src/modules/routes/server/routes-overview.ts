import { asc, eq, inArray } from 'drizzle-orm'

import { db } from '#/db'
import { can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { listRiders } from '#/modules/riders/services/riders'
import type { Rider } from '#/modules/riders/services/riders'
import { routePoints } from '#/modules/routes/db/schema'
import { listRoutes } from '#/modules/routes/services/routes'
import type { Route, RoutePoint } from '#/modules/routes/services/routes'
import { warehouses as warehousesTable } from '#/modules/warehouses/db/schema'
import { pickWarehouse } from '#/modules/warehouses/lib/warehouse-choice'
import { listWarehouses } from '#/modules/warehouses/services/warehouses'

export type RouteWarehouse = {
  id: string
  name: string
  latitude: number | null
  longitude: number | null
}

/** A route with its ordered points, so the map view needs no per-route fetch. */
export type RouteSummary = Route & { pointCount: number; points: RoutePoint[] }

export type RoutesOverview = {
  warehouses: Array<{ id: string; name: string }>
  selectedId: string | null
  /** The selected warehouse; coordinates are null until the owner sets them. */
  warehouse: RouteWarehouse | null
  routes: Array<RouteSummary>
  riders: Array<Rider>
}

/** Routes of the selected warehouse (archived too) plus the one being edited. */
export async function getRoutesOverview(
  actor: Actor,
  input: { warehouseId: string },
): Promise<RoutesOverview> {
  const warehouses = (await listWarehouses(actor)).filter(({ id }) =>
    can(actor, 'warehouse.operate', id),
  )
  const selected = pickWarehouse(warehouses, {
    requestedId: input.warehouseId,
  })
  if (!selected) {
    return {
      warehouses,
      selectedId: null,
      warehouse: null,
      routes: [],
      riders: [],
    }
  }
  const [list, riders, location] = await Promise.all([
    listRoutes(actor, { warehouseId: selected.id, includeArchived: true }),
    listRiders(actor, { warehouseId: selected.id }),
    db
      .select({
        latitude: warehousesTable.latitude,
        longitude: warehousesTable.longitude,
      })
      .from(warehousesTable)
      .where(eq(warehousesTable.id, selected.id)),
  ])
  const stored = list.length
    ? await db
        .select()
        .from(routePoints)
        .where(
          inArray(
            routePoints.routeId,
            list.map(({ id }) => id),
          ),
        )
        .orderBy(asc(routePoints.routeId), asc(routePoints.position))
    : []
  const byRoute = new Map<string, RoutePoint[]>()
  for (const point of stored)
    byRoute.set(point.routeId, [...(byRoute.get(point.routeId) ?? []), point])
  const routes = list.map((route) => {
    const points = byRoute.get(route.id) ?? []
    return { ...route, pointCount: points.length, points }
  })
  const { latitude, longitude } = location.at(0) ?? {
    latitude: null,
    longitude: null,
  }
  return {
    warehouses,
    selectedId: selected.id,
    warehouse: { id: selected.id, name: selected.name, latitude, longitude },
    routes,
    riders: riders.filter(({ active }) => active),
  }
}
