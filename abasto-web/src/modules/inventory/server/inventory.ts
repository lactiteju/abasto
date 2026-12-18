import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { can } from '#/modules/access/lib/policy'
import {
  adjustInput,
  countInput,
  lossClearInput,
  lossEditInput,
  lossInput,
  lossVoidInput,
  minimumInput,
  overviewInput,
  productLossInput,
  standardPricesInput,
  warehouseStockInput,
} from '#/modules/inventory/lib/inventory-inputs'
import { withProducts } from '#/modules/inventory/server/movement-products'
import {
  adjustLot,
  registerLoss,
} from '#/modules/inventory/services/stock-adjustments'
import {
  clearLosses,
  editLoss,
  voidLoss,
} from '#/modules/inventory/services/loss-edit'
import { registerProductLoss } from '#/modules/inventory/services/product-loss'
import { countStock } from '#/modules/inventory/services/stock-counts'
import { setMinimumStock } from '#/modules/inventory/services/stock-minimums'
import {
  getWarehouseStock,
  listLossMovements,
  listStockMovements,
} from '#/modules/inventory/services/stock-reads'
import type { InventoryOverview } from '#/modules/inventory/types/stock'
import { listWarehousePrices } from '#/modules/pricing/services/price-reads'
import { warehouseRequest } from '#/modules/warehouses/server/active-warehouse-cookie'
import { resolveActiveWarehouse } from '#/modules/warehouses/services/active-warehouse'
import { businessDate } from '#/lib/utils/format'

/** How many ledger rows the Movimientos tab loads. */
const MOVEMENT_LIMIT = 200

/** Visible warehouses, the selected one's stock and its latest movements. */
export const inventoryOverviewFn = createServerFn({ method: 'GET' })
  .validator((data: { warehouseId?: string }) => data)
  .handler(({ data }) =>
    runWithActor(async (actor): Promise<InventoryOverview> => {
      const { warehouseId } = parseInput(overviewInput, data)
      const request = warehouseRequest(warehouseId)
      // Same resolution as the secondary panels, so both show one warehouse.
      const active = await resolveActiveWarehouse(
        actor,
        warehouseId,
        request.cookieId,
      )
      const warehouses = active.warehouses.map((warehouse) => ({
        ...warehouse,
        canManage: can(actor, 'warehouse.manage', warehouse.id),
        canAdjustStock: can(actor, 'stock.adjust', warehouse.id),
      }))
      const selected = warehouses.find(({ id }) => id === active.selected?.id)
      request.remember(selected?.id)
      const today = businessDate()
      if (!selected) {
        return {
          warehouses,
          selectedId: null,
          today,
          stock: [],
          movements: [],
          losses: [],
        }
      }
      const [stock, movements, losses] = await Promise.all([
        getWarehouseStock(actor, selected.id),
        listStockMovements(actor, {
          warehouseId: selected.id,
          limit: MOVEMENT_LIMIT,
        }),
        listLossMovements(actor, {
          warehouseId: selected.id,
          limit: MOVEMENT_LIMIT,
          withCost: selected.canManage,
        }),
      ])
      return {
        warehouses,
        selectedId: selected.id,
        today,
        stock,
        movements: await withProducts(movements),
        losses,
      }
    }),
  )

/** Stock and minimums of every product in one warehouse (the order table's Existencia column). */
export const warehouseStockFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { warehouseId } = parseInput(warehouseStockInput, data)
      const stock = await getWarehouseStock(actor, warehouseId)
      return stock.map(({ productId, available, minimum }) => ({
        productId,
        available,
        minimum,
      }))
    }),
  )

/** Standard price of each product's box (default presentation) in a warehouse. */
export const purchaseStandardPricesFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { warehouseId } = parseInput(standardPricesInput, data)
      const prices = await listWarehousePrices(actor, warehouseId)
      return prices.flatMap((row) =>
        row.isDefault && row.priceCents !== null
          ? [{ productId: row.productId, priceCents: row.priceCents }]
          : [],
      )
    }),
  )

export const setMinimumFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setMinimumStock(actor, parseInput(minimumInput, data)),
    ),
  )

export const adjustLotFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => adjustLot(actor, parseInput(adjustInput, data))),
  )

export const registerLossFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => registerLoss(actor, parseInput(lossInput, data))),
  )

export const registerProductLossFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      registerProductLoss(actor, parseInput(productLossInput, data)),
    ),
  )

export const editLossFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => editLoss(actor, parseInput(lossEditInput, data))),
  )

export const voidLossFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => voidLoss(actor, parseInput(lossVoidInput, data))),
  )

export const countStockFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => countStock(actor, parseInput(countInput, data))),
  )

export const clearLossesFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      clearLosses(actor, parseInput(lossClearInput, data)),
    ),
  )
