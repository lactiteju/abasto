import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { getOpenCashSession } from '#/modules/cash/services/cash-sessions'
import { now as clockNow, businessDate } from '#/modules/orders/services/clock'
import { currentAssignments } from '#/modules/riders/lib/assignment-view'
import { lastSettledByRider } from '#/modules/riders/lib/next-assignment'
import type { SettledLine } from '#/modules/riders/lib/next-assignment'
import { listAssignableProducts } from '#/modules/riders/services/assignable-products'
import {
  getAssignment,
  listAssignments,
} from '#/modules/riders/services/assignment-reads'
import { listRiders } from '#/modules/riders/services/riders'
import type { RidersOverview } from '#/modules/riders/lib/riders-view'
import { listRoutes } from '#/modules/routes/services/routes'
import { warehouses as warehousesTable } from '#/modules/warehouses/db/schema'
import { pickWarehouse } from '#/modules/warehouses/lib/warehouse-choice'
import { listWarehouses } from '#/modules/warehouses/services/warehouses'

/** The selected warehouse (or the first operable one) with riders and today's assignments. */
export async function getRidersOverview(
  actor: Actor,
  warehouseId?: string,
  cookieId?: string | null,
): Promise<RidersOverview> {
  const warehouses = (await listWarehouses(actor)).filter(({ id }) =>
    can(actor, 'warehouse.operate', id),
  )
  const selected = pickWarehouse(warehouses, {
    requestedId: warehouseId,
    cookieId,
  })
  const now = new Date()
  if (!selected) {
    return {
      warehouses,
      selectedId: null,
      now,
      canManageRiders: false,
      canGrantRiderAccess: false,
      riders: [],
      routes: [],
      warehouseLocation: null,
      cash: null,
      assignments: [],
      products: [],
      leftovers: {},
    }
  }
  const [riders, routes, location, cash, summaries, products] =
    await Promise.all([
      listRiders(actor, { warehouseId: selected.id }),
      listRoutes(actor, { warehouseId: selected.id }),
      db
        .select({
          latitude: warehousesTable.latitude,
          longitude: warehousesTable.longitude,
        })
        .from(warehousesTable)
        .where(eq(warehousesTable.id, selected.id)),
      getOpenCashSession(actor, selected.id),
      listAssignments(actor, { warehouseId: selected.id }),
      listAssignableProducts(actor, selected.id),
    ])
  const { latitude, longitude } = location.at(0) ?? {
    latitude: null,
    longitude: null,
  }
  const assignments = await Promise.all(
    currentAssignments(summaries, businessDate(clockNow())).map(({ id }) =>
      getAssignment(actor, id),
    ),
  )
  const leftovers: Record<string, Array<SettledLine>> = {}
  for (const [riderId, assignmentId] of lastSettledByRider(summaries)) {
    const settled =
      assignments.find(({ id }) => id === assignmentId) ??
      (await getAssignment(actor, assignmentId))
    const back = settled.lines
      .filter((line) => (line.leftoverQuantity ?? 0) > 0)
      .map(({ productId, productName, leftoverQuantity }) => ({
        productId,
        productName,
        leftoverQuantity,
      }))
    if (back.length) leftovers[riderId] = back
  }
  return {
    warehouses,
    selectedId: selected.id,
    now,
    canManageRiders: can(actor, 'riders.manage'),
    canGrantRiderAccess: can(actor, 'warehouse.manage', selected.id),
    riders,
    routes: routes.map(({ id, name, defaultRiderId }) => ({
      id,
      name,
      defaultRiderId,
    })),
    warehouseLocation:
      latitude !== null && longitude !== null ? { latitude, longitude } : null,
    cash,
    assignments,
    products,
    leftovers,
  }
}
