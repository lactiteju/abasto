import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm'
import { db } from '#/db'
import type { Actor } from '#/modules/access/lib/policy'
import { productCosts } from '#/modules/pricing/db/schema'
import type { CostSource } from '#/modules/pricing/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

/** A database or an open transaction. */
export type CostExecutor = Pick<
  typeof db,
  'select' | 'selectDistinctOn' | 'insert' | 'execute'
>

/** The three supplier amounts per piece, in ten-thousandths of a peso. */
export type CostAmounts = {
  listPricePerPiece: number
  fixedDiscountPerPiece: number
  promotionPerPiece: number
}

/** What a product costs where no cost row exists yet. */
export const noCost: CostAmounts = {
  listPricePerPiece: 0,
  fixedDiscountPerPiece: 0,
  promotionPerPiece: 0,
}

export type CostRowInput = CostAmounts & {
  warehouseId: string
  productId: string
}

/**
 * Current cost (latest row already in effect) of products in one warehouse;
 * products without a row are absent from the map.
 */
export async function currentCosts(
  executor: CostExecutor,
  warehouseId: string,
  productIds?: Array<string>,
): Promise<Map<string, CostAmounts>> {
  if (productIds?.length === 0) return new Map()
  const rows = await executor
    .selectDistinctOn([productCosts.productId])
    .from(productCosts)
    .where(
      and(
        eq(productCosts.warehouseId, warehouseId),
        productIds ? inArray(productCosts.productId, productIds) : undefined,
        lte(productCosts.effectiveFrom, sql`clock_timestamp()`),
      ),
    )
    .orderBy(
      productCosts.productId,
      desc(productCosts.effectiveFrom),
      desc(productCosts.createdAt),
    )
  return new Map(
    rows.map((row) => [
      row.productId,
      {
        listPricePerPiece: row.listPricePerPiece,
        fixedDiscountPerPiece: row.fixedDiscountPerPiece,
        promotionPerPiece: row.promotionPerPiece,
      },
    ]),
  )
}

/** Current cost of one product in one warehouse (zeros when it has none). */
export async function currentCost(
  executor: CostExecutor,
  warehouseId: string,
  productId: string,
): Promise<CostAmounts> {
  return (
    (await currentCosts(executor, warehouseId, [productId])).get(productId) ??
    noCost
  )
}

/** Appends cost rows (never updates); the caller owns the transaction. */
export async function insertCosts(
  tx: CostExecutor,
  actor: Actor,
  rows: Array<CostRowInput>,
  source: CostSource,
  reason = '',
) {
  if (!rows.length) return
  for (const warehouseId of [
    ...new Set(rows.map((row) => row.warehouseId)),
  ].sort()) {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`product-costs:${warehouseId}`}, 0))`,
    )
  }
  await tx.insert(productCosts).values(
    rows.map((row) => ({
      ...row,
      effectiveFrom: sql`clock_timestamp()`,
      createdBy: actor.userId,
      source,
      reason: reason.trim(),
    })),
  )
}

/** Appends the same cost for a product in every warehouse. */
export async function insertCostInAllWarehouses(
  tx: CostExecutor,
  actor: Actor,
  productId: string,
  amounts: CostAmounts,
  source: CostSource,
) {
  const all = await tx.select({ id: warehouses.id }).from(warehouses)
  await insertCosts(
    tx,
    actor,
    all.map(({ id }) => ({ ...amounts, warehouseId: id, productId })),
    source,
  )
}

/** Every cost a product ever had in a warehouse, newest first. */
export async function costHistory(
  executor: CostExecutor,
  warehouseId: string,
  productId: string,
) {
  return executor
    .select()
    .from(productCosts)
    .where(
      and(
        eq(productCosts.warehouseId, warehouseId),
        eq(productCosts.productId, productId),
      ),
    )
    .orderBy(desc(productCosts.effectiveFrom), desc(productCosts.createdAt))
}
