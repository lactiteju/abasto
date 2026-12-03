import { inArray } from 'drizzle-orm'

import { db } from '#/db'
import { can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { presentations } from '#/modules/catalog/db/schema'
import { archivedProductIds } from '#/modules/catalog/services/product-reads'
import { getOpenCashSession } from '#/modules/cash/services/cash-sessions'
import { buildSellable } from '#/modules/counter/lib/sellable'
import type { CounterOverview } from '#/modules/counter/types/counter-view'
import { listCustomers } from '#/modules/customers/services/customers'
import { getWarehouseStock } from '#/modules/inventory/services/stock-reads'
import { listOrders } from '#/modules/orders/services/order-reads'
import { getReservationHours } from '#/modules/orders/services/reservation-settings'
import { listWarehousePrices } from '#/modules/pricing/services/price-reads'
import { listWarehouses } from '#/modules/warehouses/services/warehouses'
import { getPreferredWarehouseId } from '#/modules/warehouses/services/preferred-warehouse'

/** The selected warehouse (or the first operable one) with its orders and composer data. */
export async function getCounterOverview(
  actor: Actor,
  warehouseId?: string,
): Promise<CounterOverview> {
  const warehouses = (await listWarehouses(actor)).filter(({ id }) =>
    can(actor, 'warehouse.operate', id),
  )
  const preferredId = await getPreferredWarehouseId(actor)
  // URL choice → the user's default → the business default → the first one.
  const selected =
    warehouses.find(({ id }) => id === warehouseId) ??
    warehouses.find(({ id }) => id === preferredId) ??
    warehouses.find(({ isDefault }) => isDefault) ??
    warehouses.at(0)
  const base = {
    warehouses,
    preferredId: warehouses.some(({ id }) => id === preferredId)
      ? preferredId
      : null,
    now: new Date(),
    reservationHours: await getReservationHours(actor),
    canSetHours: can(actor, 'warehouses.manage'),
    canEditListPrices: can(actor, 'catalog.manage'),
    canEditCustomerPrices: can(actor, 'customers.manage'),
    canReopenSales: can(actor, 'sales.reopen'),
  }
  if (!selected) {
    return {
      ...base,
      selectedId: null,
      cash: null,
      canViewCashHistory: false,
      orders: [],
      customers: [],
      sellable: [],
    }
  }
  const [orders, customers, prices, stock, cash, archived] = await Promise.all([
    listOrders(actor, { warehouseId: selected.id }),
    listCustomers(actor, { active: true }),
    listWarehousePrices(actor, selected.id),
    getWarehouseStock(actor, selected.id),
    getOpenCashSession(actor, selected.id),
    archivedProductIds(),
  ])
  const barcodes = await readBarcodes(prices.map((p) => p.presentationId))
  return {
    ...base,
    selectedId: selected.id,
    cash,
    canViewCashHistory: can(actor, 'warehouse.manage', selected.id),
    orders,
    customers: customers.map(({ id, name }) => ({ id, name })),
    sellable: buildSellable(
      prices
        .filter((price) => !archived.has(price.productId))
        .map((price) => ({
          ...price,
          barcode: barcodes.get(price.presentationId) ?? null,
        })),
      stock,
    ),
  }
}

/** Barcodes of the given presentations, so the counter search finds alternate codes. */
async function readBarcodes(ids: Array<string>) {
  if (!ids.length) return new Map<string, string>()
  const rows = await db
    .select({ id: presentations.id, barcode: presentations.barcode })
    .from(presentations)
    .where(inArray(presentations.id, ids))
  return new Map(
    rows.flatMap((row) =>
      row.barcode ? [[row.id, row.barcode] as const] : [],
    ),
  )
}
