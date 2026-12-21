import { and, eq } from 'drizzle-orm'
import { db } from '#/db'
import { can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { deliveryDateFor } from '#/modules/deliveries/lib/delivery-date'
import {
  readDeliveryCutoff,
  readDeliveryEnabled,
} from '#/modules/deliveries/services/delivery-settings'
import { businessTimeZone, now } from '#/modules/orders/services/clock'
import { riderAssignments } from '#/modules/riders/db/schema'
import { listRiders } from '#/modules/riders/services/riders'
import { warehouses as warehousesTable } from '#/modules/warehouses/db/schema'
import { pickWarehouse } from '#/modules/warehouses/lib/warehouse-choice'
import { listWarehouses } from '#/modules/warehouses/services/warehouses'

export type EntregasOverview = {
  warehouses: Array<{ id: string; name: string }>
  selectedId: string | null
  enabled: boolean
  /** The day an order placed now would be delivered. */
  defaultDate: string
  /** Selected warehouse; coordinates are null until the owner sets them. */
  warehouse: {
    id: string
    name: string
    latitude: number | null
    longitude: number | null
  } | null
  /** Active riders of the selected warehouse; `onRoute` = open load in Repartos (not free). */
  riders: Array<{ id: string; name: string; onRoute: boolean }>
}

/** What the Entregas page needs before it loads a day's plan. */
export async function getEntregasOverview(
  actor: Actor,
  input: { warehouseId?: string; cookieId?: string | null },
): Promise<EntregasOverview> {
  const operable = (await listWarehouses(actor)).filter(({ id }) =>
    can(actor, 'warehouse.operate', id),
  )
  const selected = pickWarehouse(operable, {
    requestedId: input.warehouseId,
    cookieId: input.cookieId,
  })
  const [enabled, cutoff] = await Promise.all([
    readDeliveryEnabled(),
    readDeliveryCutoff(),
  ])
  const base = {
    warehouses: operable.map(({ id, name }) => ({ id, name })),
    enabled,
    defaultDate: deliveryDateFor(now(), cutoff, businessTimeZone),
  }
  if (!selected) {
    return { ...base, selectedId: null, warehouse: null, riders: [] }
  }
  const [location, riders, open] = await Promise.all([
    db
      .select({
        latitude: warehousesTable.latitude,
        longitude: warehousesTable.longitude,
      })
      .from(warehousesTable)
      .where(eq(warehousesTable.id, selected.id)),
    listRiders(actor, { warehouseId: selected.id }),
    db
      .select({ riderId: riderAssignments.riderId })
      .from(riderAssignments)
      .where(
        and(
          eq(riderAssignments.warehouseId, selected.id),
          eq(riderAssignments.status, 'En ruta'),
        ),
      ),
  ])
  const onRoute = new Set(open.map(({ riderId }) => riderId))
  const { latitude, longitude } = location.at(0) ?? {
    latitude: null,
    longitude: null,
  }
  return {
    ...base,
    selectedId: selected.id,
    warehouse: { id: selected.id, name: selected.name, latitude, longitude },
    riders: riders
      .filter(({ active }) => active)
      .map(({ id, name }) => ({ id, name, onRoute: onRoute.has(id) })),
  }
}
