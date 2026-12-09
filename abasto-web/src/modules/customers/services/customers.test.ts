import { beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { AppError } from '#/lib/errors'
import {
  createCustomer,
  getCustomer,
  listCustomers,
  setCustomerActive,
  updateCustomer,
} from '#/modules/customers/services/customers'
import {
  customerCounts,
  errorOf,
  setupActors,
} from '#/modules/customers/services/testing'

beforeEach(() => resetDatabase(db))

const forbidden = 'No tienes permiso para esta acción.'
const notFound = 'No encontramos ese cliente.'

describe('createCustomer', () => {
  test('the owner creates a customer with trimmed fields; staff can read it', async () => {
    const { owner, staff, warehouse } = await setupActors()
    const created = await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: '  Distribuidora Norte ',
      phone: ' 555 ',
      addresses: [' Calle 1 ', '', 'Calle 2'],
    })
    expect(created).toMatchObject({
      name: 'Distribuidora Norte',
      phone: '555',
      addresses: ['Calle 1', 'Calle 2'],
      active: true,
    })
    expect(created).not.toHaveProperty('creditLimitCents')
    expect(await getCustomer(staff, created.id, warehouse.id)).toEqual(created)
    expect(await listCustomers(staff, { warehouseId: warehouse.id })).toEqual([
      created,
    ])
  })

  test('rejects an empty name and a duplicate name regardless of case', async () => {
    const { owner, warehouse } = await setupActors()
    const blank = await errorOf(() =>
      createCustomer(owner, { warehouseId: warehouse.id, name: '  ' }),
    )
    expect(blank).toBeInstanceOf(AppError)
    expect(blank.code).toBe('invalid')
    expect(blank.message).toBe('Escribe el nombre del cliente.')
    await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: 'Distribuidora Norte',
    })
    const duplicate = await errorOf(() =>
      createCustomer(owner, {
        warehouseId: warehouse.id,
        name: ' DISTRIBUIDORA norte',
      }),
    )
    expect(duplicate.code).toBe('conflict')
    expect(duplicate.message).toBe('Ya existe un cliente con ese nombre.')
    expect((await customerCounts()).customers).toBe(1)
  })

  test('staff cannot create', async () => {
    const { staff, warehouse } = await setupActors()
    const error = await errorOf(() =>
      createCustomer(staff, { warehouseId: warehouse.id, name: 'X' }),
    )
    expect(error.code).toBe('forbidden')
    expect(error.message).toBe(forbidden)
    expect((await customerCounts()).customers).toBe(0)
  })
})

describe('updateCustomer', () => {
  test('updates the given fields only and can deactivate', async () => {
    const { owner, warehouse } = await setupActors()
    const created = await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: 'Norte',
      phone: '1',
    })
    const updated = await updateCustomer(
      owner,
      created.id,
      {
        name: 'Norte 2',
        active: false,
      },
      warehouse.id,
    )
    expect(updated).toMatchObject({
      name: 'Norte 2',
      phone: '1',
      active: false,
    })
    expect(await getCustomer(owner, created.id, warehouse.id)).toEqual(updated)
  })

  test('rejects blank and duplicate names and leaves the customer unchanged', async () => {
    const { owner, warehouse } = await setupActors()
    await createCustomer(owner, { warehouseId: warehouse.id, name: 'Norte' })
    const sur = await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: 'Sur',
    })
    const blank = await errorOf(() =>
      updateCustomer(owner, sur.id, { name: ' ' }, warehouse.id),
    )
    expect(blank.message).toBe('Escribe el nombre del cliente.')
    const duplicate = await errorOf(() =>
      updateCustomer(owner, sur.id, { name: 'norte' }, warehouse.id),
    )
    expect(duplicate.code).toBe('conflict')
    expect(duplicate.message).toBe('Ya existe un cliente con ese nombre.')
    expect(await getCustomer(owner, sur.id, warehouse.id)).toEqual(sur)
  })

  test('unknown customer is not found', async () => {
    const { owner, warehouse } = await setupActors()
    const error = await errorOf(() =>
      updateCustomer(owner, crypto.randomUUID(), { name: 'X' }, warehouse.id),
    )
    expect(error.code).toBe('not_found')
    expect(error.message).toBe(notFound)
  })

  test('staff cannot update', async () => {
    const { owner, staff, warehouse } = await setupActors()
    const created = await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: 'Norte',
    })
    const error = await errorOf(() =>
      updateCustomer(staff, created.id, { name: 'Otro' }, warehouse.id),
    )
    expect(error.code).toBe('forbidden')
    expect(error.message).toBe(forbidden)
    expect(await getCustomer(owner, created.id, warehouse.id)).toEqual(created)
  })
})

describe('listCustomers and getCustomer', () => {
  test('the owner filters by active; staff only ever see active customers', async () => {
    const { owner, staff, warehouse } = await setupActors()
    const norte = await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: 'Norte',
    })
    const sur = await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: 'Sur',
    })
    const off = await updateCustomer(
      owner,
      sur.id,
      { active: false },
      warehouse.id,
    )
    expect(
      (await listCustomers(owner, { warehouseId: warehouse.id })).map(
        (c) => c.name,
      ),
    ).toEqual(['Norte', 'Sur'])
    expect(
      await listCustomers(owner, { warehouseId: warehouse.id, active: true }),
    ).toEqual([norte])
    expect(
      await listCustomers(owner, { warehouseId: warehouse.id, active: false }),
    ).toEqual([off])
    expect(await listCustomers(staff, { warehouseId: warehouse.id })).toEqual([
      norte,
    ])
    expect(
      await listCustomers(staff, { warehouseId: warehouse.id, active: false }),
    ).toEqual([norte])
    const error = await errorOf(() => getCustomer(staff, sur.id, warehouse.id))
    expect(error.code).toBe('not_found')
    expect(error.message).toBe(notFound)
    expect(await getCustomer(owner, sur.id, warehouse.id)).toEqual(off)
  })
})

describe('setCustomerActive', () => {
  test('the owner hides a customer from staff and restores it; data is kept', async () => {
    const { owner, staff, warehouse } = await setupActors()
    const norte = await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: 'Norte',
    })
    const off = await setCustomerActive(owner, norte.id, false, warehouse.id)
    expect(off).toEqual({ ...norte, active: false })
    expect(await listCustomers(staff, { warehouseId: warehouse.id })).toEqual(
      [],
    )
    expect(
      await listCustomers(owner, { warehouseId: warehouse.id, active: false }),
    ).toEqual([off])
    expect(
      (await getCustomer(staff, norte.id, warehouse.id).catch((e) => e)).code,
    ).toBe('not_found')
    expect(
      await setCustomerActive(owner, norte.id, true, warehouse.id),
    ).toEqual(norte)
    expect(await listCustomers(staff, { warehouseId: warehouse.id })).toEqual([
      norte,
    ])
  })

  test('staff cannot change it; unknown customer is not found', async () => {
    const { owner, staff, warehouse } = await setupActors()
    const norte = await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: 'Norte',
    })
    const denied = await errorOf(() =>
      setCustomerActive(staff, norte.id, false, warehouse.id),
    )
    expect(denied.code).toBe('forbidden')
    expect(await getCustomer(owner, norte.id, warehouse.id)).toEqual(norte)
    const missing = await errorOf(() =>
      setCustomerActive(owner, crypto.randomUUID(), false, warehouse.id),
    )
    expect(missing.code).toBe('not_found')
  })
})

describe('customers by warehouse', () => {
  test('lists, details and writes are scoped to the warehouse', async () => {
    const { owner, staff, warehouse, other } = await setupActors()
    const here = await createCustomer(owner, {
      warehouseId: warehouse.id,
      name: 'Norte',
    })
    const there = await createCustomer(owner, {
      warehouseId: other.id,
      name: 'Sur',
    })
    expect(here.warehouseId).toBe(warehouse.id)
    expect(await listCustomers(owner, { warehouseId: warehouse.id })).toEqual([
      here,
    ])
    expect(await listCustomers(owner, { warehouseId: other.id })).toEqual([
      there,
    ])
    const hidden = await errorOf(() =>
      getCustomer(owner, there.id, warehouse.id),
    )
    expect([hidden.code, hidden.message]).toEqual(['not_found', notFound])
    const blocked = await errorOf(() =>
      updateCustomer(owner, there.id, { name: 'X' }, warehouse.id),
    )
    expect(blocked.code).toBe('not_found')
    const deactivate = await errorOf(() =>
      setCustomerActive(owner, there.id, false, warehouse.id),
    )
    expect(deactivate.code).toBe('not_found')
    expect(await getCustomer(owner, there.id, other.id)).toEqual(there)
    // Staff only see the warehouses they are assigned to.
    expect(await listCustomers(staff, { warehouseId: warehouse.id })).toEqual([
      here,
    ])
    const denied = await errorOf(() =>
      listCustomers(staff, { warehouseId: other.id }),
    )
    expect(denied.code).toBe('forbidden')
    expect(
      (await errorOf(() => getCustomer(staff, there.id, other.id))).code,
    ).toBe('forbidden')
  })

  test('the same name cannot repeat across warehouses (names stay unique)', async () => {
    const { owner, warehouse, other } = await setupActors()
    await createCustomer(owner, { warehouseId: warehouse.id, name: 'Norte' })
    const error = await errorOf(() =>
      createCustomer(owner, { warehouseId: other.id, name: 'norte' }),
    )
    expect(error.code).toBe('conflict')
  })
})
