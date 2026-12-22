import { describe, expect, test } from 'bun:test'
import {
  expiredLabel,
  findExpiredUse,
  withExpiredStock,
} from '#/modules/counter/lib/expired-stock'
import { buildSellable, groupSellable } from '#/modules/counter/lib/sellable'

const price = (presentationId: string, factor: number) => ({
  presentationId,
  productId: 'm',
  productName: 'Yoghurt Mango',
  sku: 'BP03',
  presentationName: factor === 1 ? 'Pieza' : 'Caja',
  factor,
  priceCents: 1000,
})
const stock = (available: number, expiredAvailable: number) =>
  withExpiredStock(
    buildSellable(
      [price('m1', 1), price('m24', 24)],
      [{ productId: 'm', available, expiredAvailable, unit: 'piezas' }],
    ),
  )
const optionsOf = (options: ReturnType<typeof stock>) =>
  new Map(options.map((option) => [option.presentationId, option]))

describe('expired stock at the counter', () => {
  test('buildSellable keeps expired units out of what can be reserved', () => {
    const [piece] = buildSellable(
      [price('m1', 1)],
      [
        {
          productId: 'm',
          available: 5,
          expiredAvailable: 480,
          unit: 'piezas',
        },
      ],
    )
    expect(piece).toMatchObject({
      available: 5,
      availableBase: 5,
      expiredBase: 480,
    })
  })

  test('a product with only expired stock can be typed and says so', () => {
    const options = stock(0, 480)
    expect(options.map((o) => [o.available, o.availableBase])).toEqual([
      [480, 480],
      [20, 480],
    ])
    const [product] = groupSellable(options)
    expect(expiredLabel(product)).toBe('Incluye vencido: 20 cajas (480 piezas)')
  })

  test('without expired stock nothing changes and there is no label', () => {
    const options = stock(30, 0)
    expect(options[0].availableBase).toBe(30)
    expect(expiredLabel(groupSellable(options)[0])).toBeNull()
  })

  test('only the units the current lots cannot cover are expired', () => {
    const optionOf = optionsOf(stock(30, 480))
    const use = (boxes: string, pieces: string) =>
      findExpiredUse(
        [
          { presentationId: 'm24', quantity: boxes },
          { presentationId: 'm1', quantity: pieces },
        ],
        optionOf,
      )
    expect(use('1', '6')).toEqual([])
    expect(use('1', '7')).toEqual([
      {
        productId: 'm',
        productName: 'Yoghurt Mango',
        quantity: 1,
        unit: 'piezas',
      },
    ])
    expect(use('2', '')).toMatchObject([{ quantity: 18 }])
  })
})
