import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { isLatitude, isLongitude } from '#/modules/deliveries/lib/geo'
import { requireWarehouse } from '#/modules/inventory/services/stock-ledger'
import { isUuid } from '#/modules/riders/lib/quantities'
import { warehouses } from '#/modules/warehouses/db/schema'

/**
 * Sets where a warehouse is (coordinates only; delivery rings are untouched).
 * Owner or that warehouse's manager.
 */
export async function setWarehouseLocation(
  actor: Actor,
  input: { warehouseId: string; latitude: number; longitude: number },
) {
  if (!isUuid(input.warehouseId))
    throw new AppError('not_found', 'No encontramos ese almacén.')
  authorize(actor, 'warehouse.operate', input.warehouseId)
  if (!isLatitude(input.latitude) || !isLongitude(input.longitude)) {
    throw new AppError('invalid', 'Las coordenadas del almacén no son válidas.')
  }
  await db.transaction(async (tx) => {
    await requireWarehouse(tx, input.warehouseId)
    await tx
      .update(warehouses)
      .set({ latitude: input.latitude, longitude: input.longitude })
      .where(eq(warehouses.id, input.warehouseId))
  })
}
