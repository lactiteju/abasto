import { parseEditQuantity } from '#/modules/counter/lib/order-edit-draft'
import type { LineEdit } from '#/modules/counter/lib/order-edit-draft'

type PricedLine = {
  presentationId: string
  /** Price fixed when the order was reserved. */
  unitPriceCents: number
}

type QuotedLine = {
  presentationId: string
  unitPriceCents: number | null
}

export type EditLinePrice = {
  unitPriceCents: number
  /** Unit price × the quantity typed now. */
  subtotalCents: number
}

/**
 * Price of every line of the edit. Existing lines keep the price fixed at
 * reservation; added ones use the current quote (null while it is unknown).
 * Invalid quantities count as the order's current one.
 */
export function editPricing(
  lines: ReadonlyArray<PricedLine>,
  edits: ReadonlyArray<LineEdit>,
  adds: ReadonlyArray<{ presentationId: string; quantity: string }>,
  quoted: ReadonlyMap<string, QuotedLine>,
) {
  const existing = edits.map((edit, index): EditLinePrice => {
    const unit = lines[index].unitPriceCents
    const quantity = parseEditQuantity(edit.quantity) ?? edit.original
    return { unitPriceCents: unit, subtotalCents: unit * quantity }
  })
  const added = new Map<string, EditLinePrice | null>()
  for (const line of adds) {
    const unit = quoted.get(line.presentationId)?.unitPriceCents ?? null
    const quantity = parseEditQuantity(line.quantity)
    added.set(
      line.presentationId,
      unit === null || quantity === null
        ? null
        : { unitPriceCents: unit, subtotalCents: unit * quantity },
    )
  }
  const totalCents =
    existing.reduce((sum, line) => sum + line.subtotalCents, 0) +
    [...added.values()].reduce(
      (sum, line) => sum + (line?.subtotalCents ?? 0),
      0,
    )
  return { existing, added, totalCents }
}
