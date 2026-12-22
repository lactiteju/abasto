import { z } from 'zod'

const id = z.string().min(1)
const whole = z.number().int()

const ruleInput = z.object({
  presentationId: id,
  minQuantity: whole,
  discountBps: whole.optional(),
  priceCents: whole.optional(),
})

/** Create (no id) or edit a customer with its commercial rules. */
export const saveCustomerInput = z.object({
  id: id.optional(),
  name: z.string(),
  contact: z.string(),
  phone: z.string(),
  notes: z.string(),
  /** Omitted when an edit left them alone. */
  addresses: z.array(z.string()).optional(),
  /** The addresses the form was opened with: refuses to overwrite newer ones. */
  knownAddresses: z.array(z.string()).optional(),
  active: z.boolean(),
  rules: z.array(ruleInput),
})

/** The active warehouse every customer write and detail read is scoped to. */
export const warehouseScope = z.object({ warehouseId: id })

export const saveCustomerRequest = warehouseScope.extend({
  customer: saveCustomerInput,
})

export const setCustomerActiveInput = warehouseScope.extend({
  id,
  active: z.boolean(),
})

export const customerOrdersInput = warehouseScope.extend({ customerId: id })

export type SaveCustomerInput = z.infer<typeof saveCustomerInput>
export type RuleInput = z.infer<typeof ruleInput>

/** Shared by the form and the server so both name the same range. */
export const DISCOUNT_RANGE_MESSAGE = 'El descuento debe estar entre 0 y 100 %.'
