import { beforeEach, describe, expect, test } from 'bun:test'
import { count, eq } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { resetDatabase } from '#/db/testing'
import { AppError } from '#/lib/errors'
import { businessSettings } from '#/modules/business/db/schema'
import {
  presentations,
  productCategories,
  products,
  suppliers,
} from '#/modules/catalog/db/schema'
import { customerBranches, customers } from '#/modules/customers/db/schema'
import { presentationPrices } from '#/modules/pricing/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'
import { seedProd } from '#/db/seed/prod/seed-prod'
import productSnapshot from '#/db/seed/prod/products.json'
import presentationSnapshot from '#/db/seed/prod/presentations.json'

const password = 'clave-segura-123'

const total = async (table: PgTable) =>
  (await db.select({ value: count() }).from(table))[0]?.value ?? 0

beforeEach(() => resetDatabase(db))

describe('seedProd', () => {
  test('loads the snapshot and exactly one owner on an empty database', async () => {
    const summary = await seedProd({ password })

    expect(summary).toMatchObject({
      warehouses: 2,
      suppliers: 2,
      products: 73,
      presentations: presentationSnapshot.length,
      customers: 8,
      owner: 'admin@tejulacteos.store',
    })
    expect(await total(warehouses)).toBe(2)
    expect(await total(suppliers)).toBe(2)
    expect(await total(products)).toBe(productSnapshot.length)
    expect(await total(products)).toBe(73)
    expect(await total(presentations)).toBe(presentationSnapshot.length)
    expect(await total(customers)).toBe(8)
    expect(await total(businessSettings)).toBe(1)
    expect(await total(presentationPrices)).toBe(0)

    const customerRows = await db.select().from(customers)
    const branches = await db.select().from(customerBranches)
    expect(branches.map((row) => row.address).sort()).toEqual(
      customerRows.flatMap((row) => row.addresses).sort(),
    )
    expect(customerRows.every((row) => row.userId === null)).toBe(true)

    const owners = await db.select().from(user).where(eq(user.role, 'owner'))
    expect(owners).toHaveLength(1)
    expect(owners[0].email).toBe('admin@tejulacteos.store')
    expect(owners[0].name).toBe('Administrador')
    expect(await total(user)).toBe(1)
  })

  test('creates the categories its products use', async () => {
    await seedProd({ password })
    const managed = (await db.select().from(productCategories)).map(
      ({ name, icon }) => [name, icon],
    )
    expect(managed.sort()).toEqual([
      ['Bebidas', 'beverages'],
      ['Lácteos', 'dairy'],
    ])
  })

  test('uses the given owner name', async () => {
    await seedProd({ password, name: 'Dueña' })
    const [owner] = await db.select().from(user)
    expect(owner.name).toBe('Dueña')
  })

  test('refuses a non-empty database and changes nothing', async () => {
    await seedProd({ password })
    let error: AppError | undefined
    try {
      await seedProd({ password })
    } catch (caught) {
      error = caught as AppError
    }
    expect(error).toBeInstanceOf(AppError)
    expect(error?.code).toBe('conflict')
    expect(await total(products)).toBe(73)
    expect(await total(user)).toBe(1)
  })

  test('rejects a short password before touching the database', async () => {
    let error: AppError | undefined
    try {
      await seedProd({ password: 'corta' })
    } catch (caught) {
      error = caught as AppError
    }
    expect(error?.code).toBe('invalid')
    expect(await total(products)).toBe(0)
  })
})
