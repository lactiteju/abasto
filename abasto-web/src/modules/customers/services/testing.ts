/** Shared fixtures for customers service tests. */
import { count } from 'drizzle-orm'
import { db } from '#/db'
import { createProduct, getProduct } from '#/modules/catalog/services/products'
import {
  customerCommercialRules,
  customers,
} from '#/modules/customers/db/schema'

import { signIn } from '#/modules/access/lib/testing'
import { assignWarehouse, requireActor } from '#/modules/access/services/access'
import {
  errorOf,
  setupActors as setupCatalogActors,
} from '#/modules/catalog/services/testing'
import { createWarehouse } from '#/modules/warehouses/services/warehouses'

export { errorOf }

/**
 * Owner and a cashier assigned (manager) to `warehouse` only; `other` is a
 * second warehouse the cashier does not operate.
 */
export async function setupActors() {
  const { owner, staff: cashier } = await setupCatalogActors()
  const warehouse = await createWarehouse(owner, { name: 'Tejupilco' })
  const other = await createWarehouse(owner, { name: 'Arcelia' })
  await assignWarehouse(owner, {
    userId: cashier.userId,
    warehouseId: warehouse.id,
    role: 'manager',
  })
  const staff = await requireActor(
    await signIn('cajero@abasto.test', 'secreto-456'),
  )
  return { owner, staff, warehouse, other }
}

/** Creates a product and returns its piece and box (x12) presentation ids. */
export async function createPresentations(
  owner: Parameters<typeof createProduct>[0],
  sku = 'LEC-001',
) {
  const product = await createProduct(owner, {
    name: `Leche ${sku}`,
    sku,
    category: 'Lácteos',
    unit: 'piezas',
    presentations: [
      { name: 'Pieza', factor: 1 },
      { name: 'Caja x12', factor: 12 },
    ],
    defaultIndex: 0,
  })
  const rows = (await getProduct(owner, product.id)).presentations
  const idOf = (factor: number) => rows.find((r) => r.factor === factor)!.id
  return { piece: idOf(1), box: idOf(12) }
}

const countOf = async (
  table: typeof customers | typeof customerCommercialRules,
) => (await db.select({ value: count() }).from(table))[0]?.value

export const customerCounts = async () => ({
  customers: await countOf(customers),
  rules: await countOf(customerCommercialRules),
})
