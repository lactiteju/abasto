import { eq } from 'drizzle-orm'

import { db } from '#/db'
import { can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { userWarehousePreferences } from '#/modules/warehouses/db/schema'

/** The warehouse this user chose to open with, or null. */
export async function getPreferredWarehouseId(
  actor: Actor,
): Promise<string | null> {
  const [row] = await db
    .select({ id: userWarehousePreferences.defaultWarehouseId })
    .from(userWarehousePreferences)
    .where(eq(userWarehousePreferences.userId, actor.userId))
  return row?.id ?? null
}

/** Sets (or clears, with null) the user's own default warehouse. */
export async function setPreferredWarehouse(
  actor: Actor,
  warehouseId: string | null,
) {
  if (warehouseId && !can(actor, 'warehouse.operate', warehouseId)) {
    throw new Error('No puedes usar ese almacén.')
  }
  await db
    .insert(userWarehousePreferences)
    .values({ userId: actor.userId, defaultWarehouseId: warehouseId })
    .onConflictDoUpdate({
      target: userWarehousePreferences.userId,
      set: { defaultWarehouseId: warehouseId, updatedAt: new Date() },
    })
  return { warehouseId }
}
