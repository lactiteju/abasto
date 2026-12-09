import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { sql } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'

beforeEach(() => resetDatabase(db))

/** The statements of migration 0046, as shipped. */
const statements = readFileSync(
  new URL('../../../../drizzle/0046_aberrant_darkhawk.sql', import.meta.url),
  'utf8',
)
  .split('--> statement-breakpoint')
  .map((part) => part.trim())
const backfill = statements.find((part) => part.startsWith('UPDATE'))!
const notNull = statements.find((part) => part.includes('SET NOT NULL'))!

/**
 * Puts the customers table back in its pre-0046 shape (nullable column),
 * runs the backfill and NOT NULL statements, and rolls everything back.
 */
async function backfilled(
  warehouses: Array<{ name: string; isDefault?: boolean }>,
) {
  const rollback = new Error('rollback')
  let result: Array<{ name: string; warehouse: string }> = []
  await db
    .transaction(async (tx) => {
      await tx.execute(
        sql`alter table customers alter column warehouse_id drop not null`,
      )
      for (const warehouse of warehouses) {
        await tx.execute(
          sql`insert into warehouses (name, is_default) values (${warehouse.name}, ${warehouse.isDefault ?? false})`,
        )
      }
      await tx.execute(
        sql`insert into customers (name) values ('Ana'), ('Beto')`,
      )
      await tx.execute(sql.raw(backfill))
      await tx.execute(sql.raw(notNull))
      result = (
        await tx.execute<{ name: string; warehouse: string }>(
          sql`select c.name, w.name as warehouse from customers c join warehouses w on w.id = c.warehouse_id order by c.name`,
        )
      ).rows
      throw rollback
    })
    .catch((error: unknown) => {
      if (error !== rollback) throw error
    })
  return result
}

describe('migration 0046 customers.warehouse_id', () => {
  test('backfills every customer to Tejupilco, matched ignoring case', async () => {
    const rows = await backfilled([
      { name: 'Arcelia', isDefault: true },
      { name: 'TEJUPILCO' },
    ])
    expect(rows).toEqual([
      { name: 'Ana', warehouse: 'TEJUPILCO' },
      { name: 'Beto', warehouse: 'TEJUPILCO' },
    ])
  })

  test('falls back to the default warehouse when there is no Tejupilco', async () => {
    const rows = await backfilled([
      { name: 'Arcelia' },
      { name: 'Centro', isDefault: true },
    ])
    expect(rows.map((row) => row.warehouse)).toEqual(['Centro', 'Centro'])
  })
})
