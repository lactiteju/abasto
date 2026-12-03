import { describe, expect, test } from 'bun:test'

import { editPricing } from '#/modules/counter/lib/order-edit-pricing'
import {
  initialEdits,
  setEditQuantity,
} from '#/modules/counter/lib/order-edit-draft'

const lines = [
  {
    presentationId: 'p1',
    productId: 'a',
    factor: 12,
    quantity: 2,
    unitPriceCents: 5000,
  },
]

describe('editPricing', () => {
  test('existing lines keep their reserved price at the edited quantity', () => {
    const edits = setEditQuantity(initialEdits(lines), 'p1', '3')
    const result = editPricing(lines, edits, [], new Map())
    expect(result.existing[0]).toEqual({
      unitPriceCents: 5000,
      subtotalCents: 15000,
    })
    expect(result.totalCents).toBe(15000)
  })

  test('added products use the current quote and join the total', () => {
    const quoted = new Map([
      ['p2', { presentationId: 'p2', unitPriceCents: 700 }],
    ])
    const result = editPricing(
      lines,
      initialEdits(lines),
      [{ presentationId: 'p2', quantity: '4' }],
      quoted,
    )
    expect(result.added.get('p2')).toEqual({
      unitPriceCents: 700,
      subtotalCents: 2800,
    })
    expect(result.totalCents).toBe(12800)
  })

  test('an unquoted or invalid added line has no price and adds nothing', () => {
    const result = editPricing(
      lines,
      initialEdits(lines),
      [
        { presentationId: 'p2', quantity: '4' },
        { presentationId: 'p3', quantity: 'x' },
      ],
      new Map([['p3', { presentationId: 'p3', unitPriceCents: 100 }]]),
    )
    expect(result.added.get('p2')).toBeNull()
    expect(result.added.get('p3')).toBeNull()
    expect(result.totalCents).toBe(10000)
  })

  test('a removed line contributes nothing', () => {
    const edits = setEditQuantity(initialEdits(lines), 'p1', '0')
    expect(editPricing(lines, edits, [], new Map()).totalCents).toBe(0)
  })
})
