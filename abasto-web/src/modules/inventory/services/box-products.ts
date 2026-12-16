import { and, eq, inArray } from 'drizzle-orm'
import { presentations, products } from '#/modules/catalog/db/schema'
import { currentCosts, noCost } from '#/modules/pricing/services/product-costs'
import type { Tx } from '#/modules/inventory/services/stock-ledger'

export type BoxProduct = {
  id: string
  /** Set when the product is archived; new work on it is refused. */
  archivedAt: Date | null
  supplierId: string | null
  /** Supplier list price, discount and promotion per piece (ten-thousandths of a peso). */
  listPricePerPiece: number
  fixedDiscountPerPiece: number
  promotionPerPiece: number
  /** Base units per box (default presentation); 1 without one. */
  factor: number
  presentationId: string | null
}

/**
 * Products with the factor and id of their default presentation (the box) and
 * their supplier cost in `warehouseId` (the order's warehouse).
 */
export async function loadBoxProducts(
  tx: Tx,
  ids: Array<string>,
  warehouseId: string,
): Promise<Map<string, BoxProduct>> {
  if (!ids.length) return new Map()
  const rows = await tx
    .select({
      id: products.id,
      archivedAt: products.archivedAt,
      supplierId: products.supplierId,
      factor: presentations.factor,
      presentationId: presentations.id,
    })
    .from(products)
    .leftJoin(
      presentations,
      and(
        eq(presentations.productId, products.id),
        eq(presentations.isDefault, true),
      ),
    )
    .where(inArray(products.id, ids))
  const costs = await currentCosts(tx, warehouseId, ids)
  return new Map(
    rows.map((row) => [
      row.id,
      { ...row, ...(costs.get(row.id) ?? noCost), factor: row.factor ?? 1 },
    ]),
  )
}
