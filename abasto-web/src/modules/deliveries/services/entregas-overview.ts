import { and, eq, isNull, or } from 'drizzle-orm'
import { db } from '#/db'
import { can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import {
  deliveryDateFor,
  entregasOpeningDate,
  localDate,
} from '#/modules/deliveries/lib/delivery-date'
import {
  deliveryPlanRuns,
  deliveryPlanStops,
  deliveryPlans,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import {
  readDeliveryCutoff,
  readDeliveryEnabled,
} from '#/modules/deliveries/services/delivery-settings'
import { orders } from '#/modules/orders/db/schema'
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
  /** Day the page opens on; see `entregasOpeningDate`. */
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
  const today = localDate(now(), businessTimeZone)
  const [location, riders, open, openToday, waiting] = await Promise.all([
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
    db
      .select({ id: deliveryPlanStops.id })
      .from(deliveryPlanStops)
      .innerJoin(
        deliveryPlanRuns,
        eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
      )
      .innerJoin(deliveryPlans, eq(deliveryPlans.id, deliveryPlanRuns.planId))
      .where(
        and(
          eq(deliveryPlans.warehouseId, selected.id),
          eq(deliveryPlans.deliveryDate, today),
          or(
            eq(deliveryPlanStops.status, 'Pendiente'),
            and(
              eq(deliveryPlanStops.status, 'Entregado'),
              isNull(deliveryPlanStops.settledAt),
            ),
          ),
        ),
      )
      .limit(1),
    db
      .selectDistinct({ date: orderDeliveries.deliveryDate })
      .from(orderDeliveries)
      .innerJoin(orders, eq(orders.id, orderDeliveries.orderId))
      .where(
        and(
          eq(orderDeliveries.warehouseId, selected.id),
          eq(orderDeliveries.status, 'Pendiente'),
          eq(orders.status, 'Reservado'),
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
    defaultDate: entregasOpeningDate({
      today,
      orderDate: base.defaultDate,
      hasOpenOutingToday: openToday.length > 0,
      waitingDates: waiting.map(({ date }) => date),
    }),
    selectedId: selected.id,
    warehouse: { id: selected.id, name: selected.name, latitude, longitude },
    riders: riders
      .filter(({ active }) => active)
      .map(({ id, name }) => ({ id, name, onRoute: onRoute.has(id) })),
  }
}
