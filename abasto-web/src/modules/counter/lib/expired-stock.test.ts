import { describe, expect, test } from 'bun:test'
import {
  expiredLabel,
  expiredInOrder,
  findExpiredEditUse,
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

describe('expired units in a reserved order', () => {
  const allocation = (expiresOn: string | null, quantity: number) => ({
    lotId: `${expiresOn}`,
    lotCode: 'L',
    expiresOn,
    quantity,
  })
  const line = (allocations: Array<ReturnType<typeof allocation>>) => ({
    presentationId: 'm1',
    productId: 'm',
    productName: 'Yoghurt Mango',
    factor: 1,
    quantity: allocations.reduce((sum, a) => sum + a.quantity, 0),
    allocations,
  })
  const today = '2026-12-22'

  test('a lot expiring today or without a date is not expired', () => {
    expect(
      expiredInOrder(
        [line([allocation(today, 2), allocation(null, 3)])],
        today,
      ),
    ).toEqual([])
    expect(
      expiredInOrder(
        [line([allocation('2026-12-21', 4), allocation(today, 2)])],
        today,
      ),
    ).toMatchObject([{ productName: 'Yoghurt Mango', quantity: 4 }])
  })

  test('an edit counts what current stock and freed current units cannot cover', () => {
    const options = optionsOf(stock(5, 480))
    const use = (held: ReturnType<typeof line>, quantity: string, boxes = '') =>
      findExpiredEditUse(
        [held],
        [
          {
            presentationId: 'm1',
            productId: 'm',
            factor: 1,
            original: held.quantity,
            quantity,
          },
        ],
        [{ presentationId: 'm24', quantity: boxes }],
        options,
        today,
      )
    const current = line([allocation('2099-01-01', 30)])
    const mixed = line([
      allocation('2020-01-01', 20),
      allocation('2099-01-01', 10),
    ])
    expect(use(current, '35')).toEqual([])
    expect(use(current, '36')).toMatchObject([{ quantity: 1 }])
    // 30 current units freed plus 5 free cover the 24 of the box.
    expect(use(current, '0', '1')).toEqual([])
    // Only 10 of the 30 freed are current: 24 - (5 + 10).
    expect(use(mixed, '0', '1')).toMatchObject([{ quantity: 9 }])
    // Lowering, or saving without growth, asks nothing.
    expect(use(mixed, '25')).toEqual([])
  })

  test('an edit asks when it takes again the expired units it frees', () => {
    // Nothing is free: the order holds 1 box and 13 pieces, 12 of them expired.
    const edit = (presentationId: string, factor: number) => ({
      presentationId,
      productId: 'm',
      factor,
    })
    expect(
      findExpiredEditUse(
        [line([allocation('2020-01-01', 12), allocation('2099-01-01', 1)])],
        [
          { ...edit('m1', 1), original: 13, quantity: '1' },
          { ...edit('m12', 12), original: 1, quantity: '2' },
        ],
        [],
        optionsOf(stock(0, 0)),
        today,
      ),
    ).toMatchObject([{ productName: 'Yoghurt Mango', quantity: 12 }])
  })
})
