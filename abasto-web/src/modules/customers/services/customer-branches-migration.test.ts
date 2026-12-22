import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync } from 'node:fs'
import { asc, eq, sql } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { customerBranches, customers } from '#/modules/customers/db/schema'
import { registrationRequests } from '#/modules/registrations/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

beforeEach(() => resetDatabase(db))

const folder = new URL('../../../../drizzle/', import.meta.url)

/** The data statement of the migration that creates `customer_branches`. */
function backfillStatement() {
  const statements = readdirSync(folder)
    .filter((name) => name.endsWith('.sql'))
    .map((name) => readFileSync(new URL(name, folder), 'utf8'))
    .find((text) => text.includes('CREATE TABLE "customer_branches"'))
    ?.split('--> statement-breakpoint')
  const backfill = statements?.find((part) =>
    part.includes('INSERT INTO "customer_branches"'),
  )
  if (!backfill) throw new Error('No branch backfill found')
  return backfill
}

async function backfilled(
  addresses: Array<string>,
  registrations: Array<{
    address: string
    photoKey: string
    status?: string
  }> = [],
) {
  const [warehouse] = await db
    .insert(warehouses)
    .values({ name: 'Centro' })
    .returning()
  const [customer] = await db
    .insert(customers)
    .values({ name: 'Ana', addresses, warehouseId: warehouse.id })
    .returning()
  for (const [index, registration] of registrations.entries()) {
    await db.insert(registrationRequests).values({
      businessName: 'Ana',
      contactName: 'Ana',
      phone: `722123456${index}`,
      email: `ana${index}@correo.test`,
      warehouseId: warehouse.id,
      status: 'Aprobada',
      customerId: customer.id,
      ...registration,
    })
  }
  await db.execute(sql.raw(backfillStatement()))
  const branches = await db
    .select()
    .from(customerBranches)
    .where(eq(customerBranches.customerId, customer.id))
    .orderBy(asc(customerBranches.position))
  const [after] = await db
    .select()
    .from(customers)
    .where(eq(customers.id, customer.id))
  return { branches, after }
}

describe('migration customer_branches backfill', () => {
  test('one branch per non-blank address, in order, without a pin', async () => {
    const addresses = ['Hidalgo 34', '  ', 'Morelos 108', '']
    const { branches, after } = await backfilled(addresses)
    expect(
      branches.map((b) => [b.name, b.address, b.position, b.hours]),
    ).toEqual([
      ['Sucursal 1', 'Hidalgo 34', 0, ''],
      ['Sucursal 2', 'Morelos 108', 1, ''],
    ])
    expect(branches.map((b) => [b.latitude, b.longitude, b.photoKey])).toEqual([
      [null, null, null],
      [null, null, null],
    ])
    expect(after.addresses).toEqual(addresses)
  })

  test('the only address takes the customer name and the facade photo even if edited', async () => {
    const { branches } = await backfilled(
      ['Hidalgo 34, Centro'],
      [{ address: 'Hidalgo 34', photoKey: 'registrations/a.jpg' }],
    )
    expect(branches.map((b) => [b.name, b.photoKey])).toEqual([
      ['Ana', 'registrations/a.jpg'],
    ])
  })

  test('the facade photo goes only with its own address among several', async () => {
    const { branches } = await backfilled(
      ['Morelos 108', 'Hidalgo 34'],
      [
        { address: 'Hidalgo 34', photoKey: 'registrations/a.jpg' },
        {
          address: 'Morelos 108',
          photoKey: 'registrations/b.jpg',
          status: 'Rechazada',
        },
      ],
    )
    expect(branches.map((b) => b.photoKey)).toEqual([
      null,
      'registrations/a.jpg',
    ])
  })

  test('customers without addresses, or only blank ones, get no branch', async () => {
    expect((await backfilled(['', '   '])).branches).toEqual([])
  })
})
