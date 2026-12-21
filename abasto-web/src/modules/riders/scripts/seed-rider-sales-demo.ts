/**
 * DEV ONLY. Not imported by app code.
 * Usage: bun src/modules/riders/scripts/seed-rider-sales-demo.ts
 *
 * Gives "Rosa Demo" an open model A assignment (a Centro route plus a load of
 * up to 3 products with stock) through the real `assignRider` service, so the
 * rider app can sell on the way. Does nothing when she is already en route.
 */
import { and, eq } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { riderAssignments, riders } from '#/modules/riders/db/schema'
import { assignRider } from '#/modules/riders/services/assignments'
import { listAssignableProducts } from '#/modules/riders/services/assignable-products'
import { routes } from '#/modules/routes/db/schema'

const rider = (
  await db.select().from(riders).where(eq(riders.name, 'Rosa Demo'))
).at(0)
if (!rider) throw new Error('No existe la repartidora "Rosa Demo".')
const open = (
  await db
    .select({ id: riderAssignments.id })
    .from(riderAssignments)
    .where(
      and(
        eq(riderAssignments.riderId, rider.id),
        eq(riderAssignments.status, 'En ruta'),
      ),
    )
).at(0)
if (open) {
  console.log(`Rosa ya está en ruta (${open.id}).`)
  process.exit(0)
}
const owner = (
  await db.select({ id: user.id }).from(user).where(eq(user.role, 'owner'))
).at(0)
if (!owner) throw new Error('No hay dueño.')
const actor = {
  userId: owner.id,
  role: 'owner' as const,
  assignments: new Map(),
}
const route = (
  await db
    .select()
    .from(routes)
    .where(and(eq(routes.warehouseId, rider.warehouseId), eq(routes.active, true)))
).at(0)
const products = (await listAssignableProducts(actor, rider.warehouseId)).slice(0, 3)
if (!products.length) throw new Error('No hay productos con inventario.')
const detail = await assignRider(actor, {
  riderId: rider.id,
  routeId: route?.id ?? null,
  lines: products.map((product) => ({
    productId: product.productId,
    boxes: 1,
    units: 0,
  })),
})
console.log(`Reparto ${detail.id} · ruta ${route?.name ?? 'ninguna'} · ${detail.lines.length} productos`)
process.exit(0)
