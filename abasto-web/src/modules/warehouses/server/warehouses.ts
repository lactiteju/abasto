import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { businessDate } from '#/lib/utils/format'
import { warehouseMetrics } from '#/modules/inventory/lib/stock-metrics'
import type { WarehouseMetrics } from '#/modules/inventory/lib/stock-metrics'
import { getWarehouseStock } from '#/modules/inventory/services/stock-reads'
import {
  createWarehouse,
  listWarehouses,
  renameWarehouse,
  setDefaultWarehouse,
} from '#/modules/warehouses/services/warehouses'
import type { ListedWarehouse } from '#/modules/warehouses/services/warehouses'
import { setPreferredWarehouse } from '#/modules/warehouses/services/preferred-warehouse'

const createInput = z.object({ name: z.string() })
const defaultInput = z.object({ id: z.string().min(1) })
const renameInput = z.object({ id: z.string().min(1), name: z.string() })

export type WarehouseWithMetrics = ListedWarehouse & {
  metrics: WarehouseMetrics
}

const preferredInput = z.object({ warehouseId: z.string().min(1).nullable() })

export const setPreferredWarehouseFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setPreferredWarehouse(
        actor,
        parseInput(preferredInput, data).warehouseId,
      ),
    ),
  )

export const listWarehousesFn = createServerFn({ method: 'GET' }).handler(() =>
  runWithActor((actor) => listWarehouses(actor)),
)

/** Visible warehouses with their stock metrics derived from the stock read model. */
export const warehouseOverviewFn = createServerFn({ method: 'GET' }).handler(
  () =>
    runWithActor(async (actor): Promise<Array<WarehouseWithMetrics>> => {
      const today = businessDate()
      return Promise.all(
        (await listWarehouses(actor)).map(async (warehouse) => ({
          ...warehouse,
          metrics: warehouseMetrics(
            await getWarehouseStock(actor, warehouse.id),
            today,
          ),
        })),
      )
    }),
)

export const createWarehouseFn = createServerFn({ method: 'POST' })
  .validator((data: { name: string }) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      createWarehouse(actor, parseInput(createInput, data)),
    ),
  )

export const renameWarehouseFn = createServerFn({ method: 'POST' })
  .validator((data: { id: string; name: string }) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      renameWarehouse(actor, parseInput(renameInput, data)),
    ),
  )

export const setDefaultWarehouseFn = createServerFn({ method: 'POST' })
  .validator((data: { id: string }) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setDefaultWarehouse(actor, parseInput(defaultInput, data)),
    ),
  )
