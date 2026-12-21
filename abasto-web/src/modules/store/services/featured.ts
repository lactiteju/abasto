import { and, desc, eq, gt, gte, isNull, or, sql } from 'drizzle-orm'
import { db } from '#/db'
import { products } from '#/modules/catalog/db/schema'
import { orderLines, orders } from '#/modules/orders/db/schema'
import { now } from '#/modules/orders/services/clock'
import { requireWarehouse } from '#/modules/pricing/services/price-reads'

const WINDOW_DAYS = 90

/**
 * Published product ids of one warehouse by pieces ordered in the last 90
 * days, best sellers first. Cancelled and expired orders do not count; an
 * overdue pickup counts as expired even before anything marks it.
 */
export async function listFeaturedProductIds(
  warehouseId: string,
): Promise<Array<string>> {
  await requireWarehouse(db, warehouseId)
  const at = now()
  const since = new Date(at.getTime() - WINDOW_DAYS * 86_400_000)
  const rows = await db
    .select({ id: products.id })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .innerJoin(products, eq(products.id, orderLines.productId))
    .where(
      and(
        eq(orders.warehouseId, warehouseId),
        gte(orders.createdAt, since),
        or(
          eq(orders.status, 'Recogido'),
          and(
            eq(orders.status, 'Reservado'),
            or(eq(orders.fulfillment, 'delivery'), gt(orders.expiresAt, at)),
          ),
        ),
        eq(products.published, true),
        isNull(products.archivedAt),
      ),
    )
    .groupBy(products.id)
    .orderBy(desc(sql`sum(${orderLines.baseQuantity})`), products.id)
  return rows.map((row) => row.id)
}
