import { beforeEach, describe, expect, test } from 'bun:test'
import { count, eq, sql } from 'drizzle-orm'
import { readFileSync } from 'node:fs'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { products } from '#/modules/catalog/db/schema'
import { savePieceCost } from '#/modules/catalog/services/products'
import { productCosts } from '#/modules/pricing/db/schema'
import {
  costHistory,
  currentCost,
} from '#/modules/pricing/services/product-costs'
import { errorOf, setupPricing } from '#/modules/pricing/services/testing'

beforeEach(() => resetDatabase(db))

const terms = {
  listPricePerPiece: 79500,
  fixedDiscountPerPiece: 169,
  promotionPerPiece: 2452,
}
const zero = {
  listPricePerPiece: 0,
  fixedDiscountPerPiece: 0,
  promotionPerPiece: 0,
}

describe('product costs per warehouse', () => {
  test('changing the cost in one warehouse leaves the other one alone', async () => {
    const fx = await setupPricing()
    await savePieceCost(fx.owner, fx.cola.id, terms, fx.b.id)
    expect(await currentCost(db, fx.b.id, fx.cola.id)).toEqual(terms)
    expect(await currentCost(db, fx.a.id, fx.cola.id)).toEqual(zero)
    await savePieceCost(
      fx.owner,
      fx.cola.id,
      { ...terms, listPricePerPiece: 90000 },
      fx.a.id,
    )
    expect(await currentCost(db, fx.b.id, fx.cola.id)).toEqual(terms)
    expect((await currentCost(db, fx.a.id, fx.cola.id)).listPricePerPiece).toBe(
      90000,
    )
  })

  test('every change is a new history row, newest first', async () => {
    const fx = await setupPricing()
    await savePieceCost(fx.owner, fx.cola.id, terms, fx.a.id)
    await savePieceCost(
      fx.owner,
      fx.cola.id,
      { ...terms, listPricePerPiece: 90000 },
      fx.a.id,
    )
    const history = await costHistory(db, fx.a.id, fx.cola.id)
    // The creation row, then the two saves.
    expect(history.map((row) => row.listPricePerPiece)).toEqual([
      90000, 79500, 0,
    ])
    expect(history.map((row) => row.source)).toEqual([
      'manual',
      'manual',
      'manual',
    ])
  })

  test('the history rejects UPDATE, DELETE and TRUNCATE', async () => {
    const fx = await setupPricing()
    await savePieceCost(fx.owner, fx.cola.id, terms, fx.a.id)
    const before = (await db.select({ value: count() }).from(productCosts))[0]
    await errorOf(async () => {
      await db.update(productCosts).set({ listPricePerPiece: 1 })
    })
    await errorOf(async () => {
      await db.delete(productCosts)
    })
    await errorOf(async () => {
      await db.execute(sql`truncate table product_costs`)
    })
    const after = (await db.select({ value: count() }).from(productCosts))[0]
    expect(after?.value).toBe(before?.value)
    expect(after?.value).toBeGreaterThan(0)
  })

  test('the migration backfill copies the stored amounts to every warehouse', async () => {
    const fx = await setupPricing()
    await db.update(products).set(terms).where(eq(products.id, fx.milkBox.id))
    const file = readFileSync(
      new URL('../../../../drizzle/0048_product_costs.sql', import.meta.url),
      'utf8',
    )
    const backfill = file
      .split('--> statement-breakpoint')
      .find((part) => part.trim().startsWith('INSERT INTO "product_costs"'))
    expect(backfill).toBeDefined()
    const before = (await db.select({ value: count() }).from(productCosts))[0]
    await db.execute(sql.raw(backfill!))
    const migrated = await db
      .select()
      .from(productCosts)
      .where(eq(productCosts.source, 'migration'))
    const total = (await db.select({ value: count() }).from(products))[0]
    expect(migrated.length).toBe(2 * (total?.value ?? 0))
    for (const warehouse of [fx.a.id, fx.b.id]) {
      const row = migrated.find(
        (item) =>
          item.warehouseId === warehouse && item.productId === fx.milkBox.id,
      )
      expect(row).toMatchObject(terms)
    }
    expect(before?.value).toBeGreaterThan(0)
  })
})
