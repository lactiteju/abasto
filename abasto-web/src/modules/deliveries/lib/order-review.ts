/** Pure rules of the products review: lower or remove lines, never raise; the fee stays. */

export type ReviewLine = {
  presentationId: string
  original: number
  /** Quantity typed; text while editing. */
  quantity: string
  unitPriceCents: number
}

export const startReview = (
  lines: ReadonlyArray<{
    presentationId: string
    quantity: number
    unitPriceCents: number
  }>,
): ReviewLine[] =>
  lines.map((line) => ({
    presentationId: line.presentationId,
    original: line.quantity,
    quantity: String(line.quantity),
    unitPriceCents: line.unitPriceCents,
  }))

/** Typed text as a whole quantity from 0 up to the original; blank counts as 0. */
export function parseReview(line: ReviewLine): number | null {
  const text = line.quantity.trim()
  if (text === '') return 0
  if (!/^\d+$/.test(text)) return null
  const value = Number(text)
  return value <= line.original ? value : null
}

/** Caps typed text to the original quantity (an order only goes down). */
export function capReview(text: string, original: number) {
  const clean = text.replace(/\D/g, '')
  if (clean !== '' && Number(clean) > original) return String(original)
  return clean
}

export const reviewTotal = (
  lines: ReadonlyArray<ReviewLine>,
  feeCents: number,
) =>
  lines.reduce(
    (sum, line) =>
      sum + (parseReview(line) ?? line.original) * line.unitPriceCents,
    feeCents,
  )

/** Changes to send; `error` when nothing valid, or the order would be empty. */
export function reviewChanges(lines: ReadonlyArray<ReviewLine>) {
  const changes: Array<{ presentationId: string; quantity: number }> = []
  let remaining = 0
  for (const line of lines) {
    const quantity = parseReview(line)
    if (quantity === null) return { error: 'Revisa las cantidades.' }
    if (quantity > 0) remaining += 1
    if (quantity !== line.original) {
      changes.push({ presentationId: line.presentationId, quantity })
    }
  }
  if (changes.length && remaining === 0) {
    return {
      error:
        'El pedido no puede quedar sin productos. Cancélalo desde «Corregir» si ya no se puede surtir.',
    }
  }
  return { changes }
}
