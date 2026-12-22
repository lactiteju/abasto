import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { can } from '#/modules/access/lib/policy'
import {
  customerOrdersInput,
  saveCustomerRequest,
  setCustomerActiveInput,
  warehouseScope,
} from '#/modules/customers/lib/customer-inputs'
import { listCustomerOrders } from '#/modules/customers/server/customer-orders'
import { saveCustomer } from '#/modules/customers/server/save-customer'
import { z } from 'zod'
import { warehouseRequest } from '#/modules/warehouses/server/active-warehouse-cookie'
import { resolveActiveWarehouse } from '#/modules/warehouses/services/active-warehouse'
import {
  listCommercialRules,
  setCustomerFixedPrice,
} from '#/modules/customers/services/commercial-rules'
import { listCustomerBranches } from '#/modules/customers/services/branches'
import {
  listCustomers,
  setCustomerActive,
} from '#/modules/customers/services/customers'
import type {
  CustomerView,
  RuleView,
} from '#/modules/customers/lib/customer-view'

export type CustomersOverview = {
  /** Warehouses the actor operates, and the active one (null if none). */
  warehouses: Array<{ id: string; name: string }>
  selectedId: string | null
  preferredId: string | null
  /** Only the owner edits customers and their rules. */
  canManage: boolean
  customers: Array<CustomerView>
  rules: Record<string, Array<RuleView>>
}

/**
 * The active warehouse's customers. Owner: inactive too. Staff: active only.
 * The warehouse comes from the URL, then the user's default, like Mostrador.
 */
export const customersOverviewFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor): Promise<CustomersOverview> => {
      const requested = parseInput(overviewInput, data).warehouseId
      const request = warehouseRequest(requested)
      const { warehouses, selected, preferredId } =
        await resolveActiveWarehouse(actor, requested, request.cookieId)
      request.remember(selected?.id)
      const customers = selected
        ? await listCustomers(actor, { warehouseId: selected.id })
        : []
      const canManage = can(actor, 'customers.manage')
      const rules = await Promise.all(
        customers.map((customer) => listCommercialRules(actor, customer.id)),
      )
      return {
        warehouses: warehouses.map(({ id, name }) => ({ id, name })),
        selectedId: selected?.id ?? null,
        preferredId,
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

const overviewInput = z.object({ warehouseId: z.string().min(1).optional() })

const customerPriceInput = warehouseScope.extend({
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
      saveCustomer(
        actor,
        parseInput(saveCustomerRequest, data).customer,
        parseInput(saveCustomerRequest, data).warehouseId,
      ),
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
        input.warehouseId,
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
        parseInput(customerOrdersInput, data).warehouseId,
      ),
    ),
  )

export const customerBranchesFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => {
      const input = parseInput(customerOrdersInput, data)
      return listCustomerBranches(actor, input.customerId, input.warehouseId)
    }),
  )
