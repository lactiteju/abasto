import { parseQuantity } from '#/modules/counter/lib/order-draft'
import type { DraftLine } from '#/modules/counter/lib/order-draft'
import { unitsLabel } from '#/modules/counter/lib/sellable'
import type {
  SellableOption,
  SellableProduct,
} from '#/modules/counter/lib/sellable'

/**
 * Options for a direct sale: past-expiry units count as available too, and
 * `expiredBase` still tells how many they are. Reservations use the plain ones.
 */
export function withExpiredStock(
  options: ReadonlyArray<SellableOption>,
): Array<SellableOption> {
  return options.map((option) => {
    const availableBase = option.availableBase + (option.expiredBase ?? 0)
    return {
      ...option,
      availableBase,
      available: Math.floor(availableBase / option.factor),
    }
  })
}

/** "Incluye vencido: 20 cajas (480 piezas)", or null without expired units. */
export const expiredLabel = (product: SellableProduct): string | null =>
  product.expiredBase
    ? `Incluye vencido: ${unitsLabel(product, product.expiredBase)}`
    : null

export type ExpiredUse = {
  productId: string
  productName: string
  /** Base units the current lots cannot cover. */
  quantity: number
  unit: string
}

/**
 * Products whose lines need expired units. Current lots are taken first, so
 * only what exceeds them counts. Takes the options of `withExpiredStock`.
 */
export function findExpiredUse(
  lines: ReadonlyArray<DraftLine>,
  optionOf: ReadonlyMap<string, SellableOption>,
): Array<ExpiredUse> {
  const requested = new Map<string, { option: SellableOption; base: number }>()
  for (const line of lines) {
    const option = optionOf.get(line.presentationId)
    if (!option) continue
    const base = (parseQuantity(line.quantity) ?? 0) * option.factor
    const before = requested.get(option.productId)?.base ?? 0
    requested.set(option.productId, { option, base: before + base })
  }
  return [...requested.values()].flatMap(({ option, base }) => {
    const quantity = base - (option.availableBase - (option.expiredBase ?? 0))
    return option.expiredBase && quantity > 0
      ? [
          {
            productId: option.productId,
            productName: option.productName,
            quantity,
            unit: option.unit,
          },
        ]
      : []
  })
}
