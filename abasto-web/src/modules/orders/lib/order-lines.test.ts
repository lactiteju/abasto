import { describe, expect, it } from 'bun:test'

import { sortOrderLines } from '#/modules/orders/lib/order-lines'

const line = (productName: string, presentationName = 'Pieza') => ({
  productName,
  presentationName,
})

describe('sortOrderLines', () => {
  it('orders A→Z ignoring case and accents', () => {
    const names = sortOrderLines([
      line('zanahoria'),
      line('Árbol'),
      line('crema'),
      line('Arroz'),
    ]).map((l) => l.productName)
    expect(names).toEqual(['Árbol', 'Arroz', 'crema', 'zanahoria'])
  })

  it('breaks ties by presentation and does not mutate the input', () => {
    const input = [line('Leche', 'Pieza'), line('Leche', 'Caja')]
    expect(sortOrderLines(input).map((l) => l.presentationName)).toEqual([
      'Caja',
      'Pieza',
    ])
    expect(input[0].presentationName).toBe('Pieza')
  })
})
