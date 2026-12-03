import { lots } from '#/modules/inventory/db/schema'
import { appendMovement } from '#/modules/inventory/services/stock-ledger'
import type { Lot, Tx } from '#/modules/inventory/services/stock-ledger'

/** Creates a lot and brings it to `units` with a 'purchase' movement. */
export async function receiveLot(
  tx: Tx,
  input: {
    productId: string
    warehouseId: string
    purchaseLineId: string | null
    purchaseId: string
    code: string
    expiresOn: string | null
    units: number
    costCents: number
    reason: string
    actorId: string
  },
): Promise<Lot> {
  const [lot] = await tx
    .insert(lots)
    .values({
      productId: input.productId,
      warehouseId: input.warehouseId,
      purchaseLineId: input.purchaseLineId,
      code: input.code,
      expiresOn: input.expiresOn,
      receivedQuantity: input.units,
      receivedCostCents: input.costCents,
      onHand: 0,
    })
    .returning()
  await appendMovement(tx, lot, {
    type: 'purchase',
    quantity: input.units,
    reason: input.reason,
    reference: input.purchaseId,
    actorId: input.actorId,
  })
  return { ...lot, onHand: input.units }
}
