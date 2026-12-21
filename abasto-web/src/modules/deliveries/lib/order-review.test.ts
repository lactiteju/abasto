import { describe, expect, test } from 'bun:test'
import {
  capReview,
  parseReview,
  reviewChanges,
  reviewTotal,
  startReview,
} from '#/modules/deliveries/lib/order-review'

const lines = startReview([
  { presentationId: 'a', quantity: 3, unitPriceCents: 1000 },
  { presentationId: 'b', quantity: 1, unitPriceCents: 5000 },
])

describe('order review', () => {
  test('caps to the original and never raises', () => {
    expect(capReview('9', 3)).toBe('3')
    expect(capReview('x2', 3)).toBe('2')
    expect(parseReview({ ...lines[0], quantity: '4' })).toBeNull()
  })

  test('total keeps the fee and follows the typed quantities', () => {
    expect(reviewTotal(lines, 2500)).toBe(3000 + 5000 + 2500)
    const lowered = [
      { ...lines[0], quantity: '1' },
      { ...lines[1], quantity: '' },
    ]
    expect(reviewTotal(lowered, 2500)).toBe(1000 + 2500)
  })

  test('changes list only edited lines; emptying the order is refused', () => {
    expect(reviewChanges(lines)).toEqual({ changes: [] })
    expect(reviewChanges([{ ...lines[0], quantity: '0' }, lines[1]])).toEqual({
      changes: [{ presentationId: 'a', quantity: 0 }],
    })
    expect(
      reviewChanges([
        { ...lines[0], quantity: '0' },
        { ...lines[1], quantity: '0' },
      ]).error,
    ).toContain('sin productos')
  })
})
