import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { can } from '#/modules/access/lib/policy'
import {
  historyInput,
  pricingOverviewInput,
  setPricesInput,
} from '#/modules/pricing/lib/pricing-inputs'
import {
  getPriceHistory,
  listWarehousePrices,
} from '#/modules/pricing/services/price-reads'
import { setPrices } from '#/modules/pricing/services/prices'
import { currentCosts } from '#/modules/pricing/services/product-costs'
import { db } from '#/db'
import { warehouseRequest } from '#/modules/warehouses/server/active-warehouse-cookie'
import { pickWarehouse } from '#/modules/warehouses/lib/warehouse-choice'
import { listWarehouses } from '#/modules/warehouses/services/warehouses'

/** Warehouses the actor sees, flagged with whether they may read costs (`canManage`) and change prices (`canEditPrices`, owner only). */
export const pricingOverviewFn = createServerFn({ method: 'GET' })
  .validator((data: { warehouseId?: string }) => data)
  .handler(({ data }) => {
    // Stable URL per warehouse: never let the browser replay a pre-save read.
    setResponseHeader('Cache-Control', 'no-store')
    return runWithActor(async (actor) => {
      const { warehouseId } = parseInput(pricingOverviewInput, data)
      const visible = await listWarehouses(actor)
      const warehouses = visible.map((warehouse) => ({
        ...warehouse,
        canManage: can(actor, 'warehouse.manage', warehouse.id),
        canEditPrices: can(actor, 'catalog.manage'),
      }))
      const request = warehouseRequest(warehouseId)
      const selected = pickWarehouse(warehouses, {
        requestedId: warehouseId,
        cookieId: request.cookieId,
      })
      request.remember(selected?.id)
      const rows = selected ? await listWarehousePrices(actor, selected.id) : []
      // Supplier costs of the selected warehouse, only for those who may read them.
      const costs =
        selected && can(actor, 'warehouse.manage', selected.id)
          ? Object.fromEntries(await currentCosts(db, selected.id))
          : {}
      return { warehouses, selectedId: selected?.id ?? null, rows, costs }
    })
  })

export const setPricesFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => setPrices(actor, parseInput(setPricesInput, data))),
  )

export const priceHistoryFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) => {
    setResponseHeader('Cache-Control', 'no-store')
    return runWithActor((actor) =>
      getPriceHistory(actor, parseInput(historyInput, data)),
    )
  })
