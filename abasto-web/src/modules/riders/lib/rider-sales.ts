/** Pure rules of the sales a rider declares on the way (model A). */

export type SaleLineDraft = { presentationId: string; quantity: number }

/** Base units still on the truck after the declared sales; never below zero. */
export const remainingBase = (assigned: number, soldBase: number) =>
  Math.max(0, assigned - soldBase)

/** Change owed to the customer; negative means the cash does not cover the total. */
export const changeOf = (cashCents: number, totalCents: number) =>
  cashCents - totalCents

/** Merges lines of the same presentation, keeping first-seen order. */
export function mergeLines<T extends SaleLineDraft>(
  lines: ReadonlyArray<T>,
): Array<T> {
  const merged = new Map<string, T>()
  for (const line of lines) {
    const known = merged.get(line.presentationId)
    merged.set(
      line.presentationId,
      known ? { ...known, quantity: known.quantity + line.quantity } : line,
    )
  }
  return [...merged.values()]
}

/** What settlement prefill takes from the declared sales of an assignment. */
export type SalesPrefill = {
  /** Base units declared sold, per product. */
  soldByProduct: Map<string, number>
  /** Cash the sales brought (totals; change already handed back). */
  cashCents: number
}

/** Boxes and loose units to prefill «Regresó» with: assigned − sold, capped at zero. */
export function leftoverPrefill(
  assignedQuantity: number,
  soldBase: number,
  boxFactor: number,
): { boxes: string; units: string } {
  const left = remainingBase(assignedQuantity, soldBase)
  const boxes = Math.floor(left / boxFactor)
  return { boxes: String(boxes), units: String(left - boxes * boxFactor) }
}
