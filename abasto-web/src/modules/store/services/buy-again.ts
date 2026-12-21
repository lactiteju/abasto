/**
 * "Comprar de nuevo": products the signed-in customer ordered before, most
 * recently ordered first, projected exactly like the catalog of a warehouse.
 */
import { desc, eq, max } from 'drizzle-orm'
import { db } from '#/db'
import { orderLines, orders } from '#/modules/orders/db/schema'
import { getStoreCatalog } from '#/modules/store/services/storefront'
import type { StoreProduct } from '#/modules/store/services/storefront'
import type { StoreCustomer } from '#/modules/store/services/store-access'

export const buyAgainLimit = 10

/**
 * Distinct products from the customer's past orders (any status), newest
 * order first. Products not sellable in the warehouse (unpublished, unpriced)
 * are left out, and the limit applies after that filter.
 */
export async function listBuyAgain(
  customer: StoreCustomer,
  warehouseId: string,
): Promise<Array<StoreProduct>> {
  const ordered = await db
    .select({
      productId: orderLines.productId,
      lastOrderedAt: max(orders.createdAt),
    })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .where(eq(orders.customerId, customer.customerId))
    .groupBy(orderLines.productId)
    .orderBy(desc(max(orders.createdAt)), orderLines.productId)
  if (!ordered.length) return []
  const catalog = new Map(
    (await getStoreCatalog(warehouseId)).map((product) => [
      product.id,
      product,
    ]),
  )
  return ordered
    .flatMap(({ productId }) => catalog.get(productId) ?? [])
    .slice(0, buyAgainLimit)
}
