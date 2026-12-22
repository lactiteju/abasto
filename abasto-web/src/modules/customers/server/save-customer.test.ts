import { beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { customers } from '#/modules/customers/db/schema'
import {
  createBranch,
  listBranches,
} from '#/modules/customers/services/branches'
import { listCommercialRules } from '#/modules/customers/services/commercial-rules'
import {
  getCustomer,
  listCustomers,
} from '#/modules/customers/services/customers'
import {
  customerCounts,
  createPresentations,
  errorOf,
  setupActors,
} from '#/modules/customers/services/testing'
import { saveCustomer } from '#/modules/customers/server/save-customer'
import type { SaveCustomerInput } from '#/modules/customers/lib/customer-inputs'

beforeEach(() => resetDatabase(db))

const base: SaveCustomerInput = {
  name: 'Distribuidora Norte',
  contact: 'Ana',
  phone: '555',
  notes: '',
  addresses: ['Calle 1'],
  active: true,
  rules: [],
}

describe('saveCustomer', () => {
  test('the owner creates a customer with rules in one call', async () => {
    const { owner, warehouse } = await setupActors()
    const { box } = await createPresentations(owner)
    const saved = await saveCustomer(
      owner,
      {
        ...base,
        rules: [{ presentationId: box, minQuantity: 5, discountBps: 1000 }],
      },
      warehouse.id,
    )
    expect(saved.customer).toMatchObject({ name: 'Distribuidora Norte' })
    expect(saved.rules).toEqual([
      expect.objectContaining({ presentationId: box, discountBps: 1000 }),
    ])
  })

  test('a stale edit never removes a branch the customer added meanwhile', async () => {
    const { owner, warehouse } = await setupActors()
    const { customer } = await saveCustomer(owner, base, warehouse.id)
    await createBranch(customer.id, {
      name: 'Bodega',
      address: 'Calle 2',
      hours: '',
      point: null,
    })
    const names = async () =>
      (await listBranches(customer.id)).map((branch) => branch.address)
    const { addresses: _, ...rest } = base
    await saveCustomer(
      owner,
      { ...rest, id: customer.id, phone: '777' },
      warehouse.id,
    )
    expect(await names()).toEqual(['Calle 1', 'Calle 2'])
    const stale = await errorOf(() =>
      saveCustomer(
        owner,
        {
          ...base,
          id: customer.id,
          phone: '888',
          addresses: ['Calle 9'],
          knownAddresses: ['Calle 1'],
        },
        warehouse.id,
      ),
    )
    expect(stale).toMatchObject({ code: 'conflict' })
    expect(await names()).toEqual(['Calle 1', 'Calle 2'])
    const [row] = await db
      .select({ phone: customers.phone })
      .from(customers)
      .where(eq(customers.id, customer.id))
    expect(row.phone).toBe('777')
  })

  test('editing updates fields, deactivates and replaces the rules', async () => {
    const { owner, warehouse } = await setupActors()
    const { box, piece } = await createPresentations(owner)
    const first = await saveCustomer(
      owner,
      {
        ...base,
        rules: [{ presentationId: box, minQuantity: 5, discountBps: 1000 }],
      },
      warehouse.id,
    )
    const edited = await saveCustomer(
      owner,
      {
        ...base,
        id: first.customer.id,
        name: 'Norte SA',
        active: false,
        rules: [{ presentationId: piece, minQuantity: 1, priceCents: 900 }],
      },
      warehouse.id,
    )
    expect(edited.customer).toMatchObject({
      name: 'Norte SA',
      active: false,
    })
    expect(await listCommercialRules(owner, first.customer.id)).toEqual([
      expect.objectContaining({
        presentationId: piece,
        priceCents: 900,
        discountBps: null,
      }),
    ])
    expect(await customerCounts()).toEqual({ customers: 1, rules: 1 })
  })

  test('staff cannot create or edit and nothing changes', async () => {
    const { owner, staff, warehouse } = await setupActors()
    const created = await saveCustomer(owner, base, warehouse.id)
    expect(
      (await errorOf(() => saveCustomer(staff, base, warehouse.id))).message,
    ).toBe('No tienes permiso para esta acción.')
    expect(
      (
        await errorOf(() =>
          saveCustomer(
            staff,
            {
              ...base,
              id: created.customer.id,
              name: 'Otro',
            },
            warehouse.id,
          ),
        )
      ).code,
    ).toBe('forbidden')
    expect(
      (await getCustomer(owner, created.customer.id, warehouse.id)).name,
    ).toBe('Distribuidora Norte')
    expect(await customerCounts()).toEqual({ customers: 1, rules: 0 })
  })

  test('a duplicate name is reported and creates nothing', async () => {
    const { owner, warehouse } = await setupActors()
    await saveCustomer(owner, base, warehouse.id)
    expect(
      (
        await errorOf(() =>
          saveCustomer(
            owner,
            { ...base, name: 'distribuidora norte' },
            warehouse.id,
          ),
        )
      ).message,
    ).toBe('Ya existe un cliente con ese nombre.')
    expect(
      (await listCustomers(owner, { warehouseId: warehouse.id })).length,
    ).toBe(1)
  })

  test('a failure after creating says the customer exists', async () => {
    const { owner, warehouse } = await setupActors()
    const error = await errorOf(() =>
      saveCustomer(
        owner,
        {
          ...base,
          rules: [
            {
              presentationId: '00000000-0000-4000-8000-000000000000',
              minQuantity: 1,
              discountBps: 500,
            },
          ],
        },
        warehouse.id,
      ),
    )
    expect(error.code).toBe('not_found')
    expect(error.message).toBe(
      'El cliente se creó, pero no se guardaron sus condiciones: No encontramos esa presentación.',
    )
    expect(
      (await listCustomers(owner, { warehouseId: warehouse.id })).length,
    ).toBe(1)
  })

  test('editing an unknown customer is not found', async () => {
    const { owner, warehouse } = await setupActors()
    expect(
      (
        await errorOf(() =>
          saveCustomer(
            owner,
            {
              ...base,
              id: '00000000-0000-4000-8000-000000000000',
            },
            warehouse.id,
          ),
        )
      ).message,
    ).toBe('No encontramos ese cliente.')
  })
})
