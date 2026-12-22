import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { isUniqueViolation } from '#/db/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { insertUser, prepareUser } from '#/modules/access/services/access'
import { requireWarehouse } from '#/modules/inventory/services/stock-ledger'
import { riders } from '#/modules/riders/db/schema'
import { cleanPhone } from '#/modules/riders/lib/rider-inputs'
import {
  cleanName,
  duplicateName,
  requireWarehouseId,
} from '#/modules/riders/services/riders'
import type { Rider } from '#/modules/riders/services/riders'

/** A new rider with their app account: both are stored, or neither. */
export async function registerRider(
  actor: Actor,
  input: {
    warehouseId: string
    name: string
    phone?: string
    username: string
    password: string
  },
): Promise<Rider & { username: string | null }> {
  authorize(actor, 'riders.manage')
  requireWarehouseId(input.warehouseId)
  const name = cleanName(input.name)
  const phone = cleanPhone(input.phone)
  // Hashing is slow: done before the transaction opens.
  const prepared = await prepareUser(
    { name, username: input.username, password: input.password },
    'rider',
  )
  return db.transaction(async (tx) => {
    await requireWarehouse(tx, input.warehouseId)
    let riderId: string
    try {
      const [inserted] = await tx
        .insert(riders)
        .values({
          warehouseId: input.warehouseId,
          name,
          phone,
          createdBy: actor.userId,
        })
        .returning({ id: riders.id })
      riderId = inserted.id
    } catch (error) {
      if (isUniqueViolation(error)) throw duplicateName()
      throw error
    }
    const account = await insertUser(tx, prepared)
    const [rider] = await tx
      .update(riders)
      .set({ userId: account.id })
      .where(eq(riders.id, riderId))
      .returning()
    return { ...rider, username: account.username }
  })
}
