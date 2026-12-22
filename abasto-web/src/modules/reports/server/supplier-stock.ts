import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  getInventoryAtCost,
  getSupplierEntries,
} from '#/modules/reports/services/supplier-stock'

const scope = {
  warehouseId: z.string().min(1).optional(),
  supplierId: z.string().min(1).optional(),
}
const supplierEntriesInput = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  ...scope,
})
const inventoryAtCostInput = z.object({ day: z.string().min(1), ...scope })

/** Supplier deliveries of a range for the owner or a manager; the service checks the scope. */
export const supplierEntriesFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getSupplierEntries(actor, parseInput(supplierEntriesInput, data)),
    ),
  )

/** Stock of a day at supplier cost for the owner or a manager; the service checks the scope. */
export const inventoryAtCostFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getInventoryAtCost(actor, parseInput(inventoryAtCostInput, data)),
    ),
  )
