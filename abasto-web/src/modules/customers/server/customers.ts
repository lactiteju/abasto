import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { can } from '#/modules/access/lib/policy'
import {
  customerOrdersInput,
  saveCustomerInput,
  setCustomerActiveInput,
} from '#/modules/customers/lib/customer-inputs'
import { listCustomerOrders } from '#/modules/customers/server/customer-orders'
import { saveCustomer } from '#/modules/customers/server/save-customer'
import { z } from 'zod'
import {
  listCommercialRules,
  setCustomerFixedPrice,
} from '#/modules/customers/services/commercial-rules'
import {
  listCustomers,
  setCustomerActive,
} from '#/modules/customers/services/customers'
import type {
  CustomerView,
  RuleView,
} from '#/modules/customers/lib/customer-view'

export type CustomersOverview = {
  /** Only the owner edits customers and their rules. */
  canManage: boolean
  customers: Array<CustomerView>
  rules: Record<string, Array<RuleView>>
}

/** Owner: every customer, inactive too. Staff: active customers only. */
export const customersOverviewFn = createServerFn({ method: 'GET' }).handler(
  () =>
    runWithActor(async (actor): Promise<CustomersOverview> => {
      const customers = await listCustomers(actor)
      const canManage = can(actor, 'customers.manage')
      const rules = await Promise.all(
        customers.map((customer) => listCommercialRules(actor, customer.id)),
      )
      return {
        canManage,
        customers: customers.map(
          ({ id, name, contact, phone, addresses, notes, active, userId }) => ({
            id,
            name,
            contact,
            phone,
            addresses,
            notes,
            active,
            hasStoreAccess: canManage && userId !== null,
          }),
        ),
        rules: Object.fromEntries(
          customers.map((customer, index) => [customer.id, rules[index]]),
        ),
      }
    }),
)

const customerPriceInput = z.object({
  customerId: z.string().min(1),
  presentationId: z.string().min(1),
  priceCents: z.number().int(),
})

/** Quick action from a sale: this customer's fixed price for one presentation. */
export const setCustomerPriceFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setCustomerFixedPrice(actor, parseInput(customerPriceInput, data)),
    ),
  )

export const saveCustomerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      saveCustomer(actor, parseInput(saveCustomerInput, data)),
    ),
  )

/** Owner: hides ("deletes") or restores a customer; history is kept. */
export const setCustomerActiveFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const input = parseInput(setCustomerActiveInput, data)
      const { id, active } = await setCustomerActive(
        actor,
        input.id,
        input.active,
      )
      return { id, active }
    }),
  )

export const customerOrdersFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listCustomerOrders(
        actor,
        parseInput(customerOrdersInput, data).customerId,
      ),
    ),
  )
