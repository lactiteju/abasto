import { z } from 'zod'

const id = z.string().min(1)
const whole = z.number().int()

/** One ordered line: whole boxes plus optional loose pieces (the service checks the signs and that something is ordered). */
const orderLine = z.object({
  productId: id,
  boxes: whole,
  pieces: whole.optional(),
})

export const supplierOrderInput = z.object({
  supplierId: id,
  warehouseId: id,
  expectedOn: z.string().optional(),
  lines: z.array(orderLine),
  /** Open "Por reponer" balances of the supplier closed "a lo chino" by this order. */
  discounts: z.array(z.object({ pendingId: id })).optional(),
})

/** Edit of a pending order: the full set of lines it ends with. */
export const editSupplierOrderInput = z.object({
  purchaseId: id,
  lines: z.array(orderLine),
})
