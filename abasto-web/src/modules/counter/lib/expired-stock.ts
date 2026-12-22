import { parseQuantity } from '#/modules/counter/lib/order-draft'
import type { DraftLine } from '#/modules/counter/lib/order-draft'
import { parseEditQuantity } from '#/modules/counter/lib/order-edit-draft'
import type { LineEdit } from '#/modules/counter/lib/order-edit-draft'
import { unitsLabel } from '#/modules/counter/lib/sellable'
import type {
  SellableOption,
  SellableProduct,
} from '#/modules/counter/lib/sellable'
import type { OrderLineDetail } from '#/modules/orders/services/order-reads'

/**
 * Options for a direct sale or an order edit: past-expiry units count as
 * available too, and `expiredBase` still tells how many they are. New
 * reservations use the plain ones.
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

type HeldLine = Pick<
  OrderLineDetail,
  'presentationId' | 'productId' | 'productName' | 'allocations'
>

/** Base units of the line held in lots past their expiry day. */
const expiredHeld = (line: HeldLine, today: string) =>
  line.allocations
    .filter((a) => a.expiresOn !== null && a.expiresOn < today)
    .reduce((sum, a) => sum + a.quantity, 0)

/** Past-expiry units a reserved order holds, per product: delivering it asks first. */
export function expiredInOrder(
  lines: ReadonlyArray<HeldLine>,
  today: string,
): Array<ExpiredUse> {
  const uses = new Map<string, ExpiredUse>()
  for (const line of lines) {
    const quantity = expiredHeld(line, today)
    if (!quantity) continue
    const { productId, productName } = line
    const before = uses.get(productId)?.quantity ?? 0
    uses.set(productId, {
      productId,
      productName,
      quantity: before + quantity,
      unit: 'piezas',
    })
  }
  return [...uses.values()]
}

/**
 * Products whose edit needs more expired units. What grows is covered first by
 * current stock and by the current units other lines free (a lowered line
 * gives its expired units back first, as the server does). Takes the options
 * of `withExpiredStock`.
 */
export function findExpiredEditUse(
  held: ReadonlyArray<HeldLine>,
  edits: ReadonlyArray<LineEdit>,
  adds: ReadonlyArray<DraftLine>,
  optionOf: ReadonlyMap<string, SellableOption>,
  today: string,
): Array<ExpiredUse> {
  const heldOf = new Map(held.map((line) => [line.presentationId, line]))
  const needed = new Map<string, number>()
  const need = (productId: string, base: number) =>
    needed.set(productId, (needed.get(productId) ?? 0) + base)
  for (const edit of edits) {
    const target = parseEditQuantity(edit.quantity) ?? edit.original
    const grown = (target - edit.original) * edit.factor
    const line = heldOf.get(edit.presentationId)
    const expired = line ? expiredHeld(line, today) : 0
    need(edit.productId, grown < 0 ? Math.min(0, grown + expired) : grown)
  }
  for (const line of adds) {
    const option = optionOf.get(line.presentationId)
    if (option) {
      need(
        option.productId,
        (parseQuantity(line.quantity) ?? 0) * option.factor,
      )
    }
  }
  const options = new Map(
    [...optionOf.values()].map((option) => [option.productId, option]),
  )
  return [...needed].flatMap(([productId, base]) => {
    const option = options.get(productId)
    if (!option) return []
    // Even with none free: the edit may take again expired units it frees.
    const current = option.availableBase - (option.expiredBase ?? 0)
    const quantity = base - current
    return quantity > 0
      ? [
          {
            productId,
            productName: option.productName,
            quantity,
            unit: option.unit,
          },
        ]
      : []
  })
}
