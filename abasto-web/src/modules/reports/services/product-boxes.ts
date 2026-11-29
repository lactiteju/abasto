import { sql } from 'drizzle-orm'
import { db } from '#/db'
import { uuidList } from '#/modules/reports/services/report-scope'

type PresentationRow = { product_id: string; name: string; factor: number }

export type Box = { name: string; factor: number }

/** Box presentation: the one named "caja…", else the largest factor above 1. */
export function boxesOf(
  rows: ReadonlyArray<PresentationRow>,
  units: ReadonlyMap<string, string>,
): Map<string, Box> {
  const result = new Map<string, Box>()
  const byProduct = new Map<string, Array<PresentationRow>>()
  for (const row of rows) {
    byProduct.set(row.product_id, [
      ...(byProduct.get(row.product_id) ?? []),
      row,
    ])
  }
  for (const [productId, items] of byProduct) {
    const larger = items.filter((item) => item.factor > 1)
    const pool = larger.filter((item) => /^caja/i.test(item.name.trim()))
    const best = (pool.length ? pool : larger).reduce<PresentationRow | null>(
      (top, item) => (!top || item.factor > top.factor ? item : top),
      null,
    )
    result.set(
      productId,
      best
        ? { name: best.name, factor: best.factor }
        : { name: units.get(productId) ?? '', factor: 1 },
    )
  }
  return result
}

export async function presentationsOf(productIds: ReadonlyArray<string>) {
  if (!productIds.length) return []
  const result = await db.execute<PresentationRow>(sql`
    select product_id::text as product_id, name, factor
    from presentations where product_id in (${uuidList(productIds)})`)
  return result.rows
}
