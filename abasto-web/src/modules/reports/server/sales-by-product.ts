import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  getSalesByProduct,
  listReportCustomers,
} from '#/modules/reports/services/sales-by-product'

const reportCustomersInput = z.object({
  warehouseId: z.string().min(1).optional(),
})

const salesByProductInput = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  warehouseId: z.string().min(1).optional(),
  supplierId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
})

/** "Reporte de ventas" by product for the owner or a manager (own warehouses); the service checks scope and range. */
export const salesByProductFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getSalesByProduct(actor, parseInput(salesByProductInput, data)),
    ),
  )

/** Active customers for the report's customer select (owner or manager). */
export const reportCustomersFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listReportCustomers(
        actor,
        parseInput(reportCustomersInput, data).warehouseId,
      ),
    ),
  )
