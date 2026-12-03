import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { previewQuote } from '#/modules/counter/server/quote-preview'
import { createOrder } from '#/modules/orders/services/orders'
import {
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import type { OrdersFixture } from '#/modules/orders/services/testing'
import { setPrices } from '#/modules/pricing/services/prices'

beforeEach(() => resetDatabase(db))
afterEach(() => useClock(null))

/** Water is sold by the box (12 pieces) by default. */
const boxes = (count: number) => count * 12

/** Water box standard price in warehouse A. */
const standard = (fx: OrdersFixture, priceCents: number) =>
  setPrices(fx.owner, {
    warehouseId: fx.a.id,
    prices: [{ presentationId: fx.box(fx.water).id, priceCents }],
  })

/** Oldest lot: 4 boxes; newer: 20 boxes. Lots carry only their cost. */
async function twoLots(fx: OrdersFixture) {
  const oldest = await receive(fx, {
    productId: fx.water.id,
    quantity: boxes(4),
    totalCostCents: 12000,
  })
  const newer = await receive(fx, {
    productId: fx.water.id,
    quantity: boxes(20),
    totalCostCents: 64000,
  })
  return { oldest, newer }
}

const order = (fx: OrdersFixture, quantity: number) =>
  createOrder(fx.staffA, {
    warehouseId: fx.a.id,
    customerId: fx.customer.id,
    lines: [{ presentationId: fx.box(fx.water).id, quantity }],
  })

const preview = (fx: OrdersFixture, quantity: number) =>
  previewQuote(fx.staffA, {
    warehouseId: fx.a.id,
    customerId: fx.customer.id,
    lines: [{ presentationId: fx.box(fx.water).id, quantity }],
  })

describe('orders priced by the catalog, FIFO only picks lots', () => {
  test('every line is charged the standard price whatever lot it takes', async () => {
    const fx = await setupOrders()
    await standard(fx, 3500)
    const { oldest, newer } = await twoLots(fx)
    const placed = await order(fx, 10)
    expect(placed.lines[0]).toMatchObject({
      listPriceCents: 3500,
      unitPriceCents: 3500,
      lineTotalCents: 35000,
    })
    const taken = Object.fromEntries(
      placed.lines[0].allocations.map((a) => [a.lotId, a.quantity]),
    )
    expect(taken).toEqual({ [oldest.id]: boxes(4), [newer.id]: boxes(6) })
  })

  test('takes the oldest received lot first even when a newer one expires earlier', async () => {
    const fx = await setupOrders()
    await standard(fx, 3500)
    const first = await receive(fx, {
      productId: fx.water.id,
      quantity: boxes(2),
      totalCostCents: 6000,
      expiresOn: '2099-06-01',
    })
    await receive(fx, {
      productId: fx.water.id,
      quantity: boxes(2),
      totalCostCents: 6000,
      expiresOn: '2099-01-01',
    })
    const placed = await order(fx, 1)
    expect(placed.lines[0].allocations[0].lotId).toBe(first.id)
  })

  test('an expired oldest lot is skipped', async () => {
    const fx = await setupOrders()
    await standard(fx, 3500)
    // 12:00 in Mexico City on 2097-01-10.
    useClock(() => new Date('2097-01-10T18:00:00Z'))
    await receive(fx, {
      productId: fx.water.id,
      quantity: boxes(2),
      totalCostCents: 6000,
      expiresOn: '2097-01-09',
    })
    const fresh = await receive(fx, {
      productId: fx.water.id,
      quantity: boxes(2),
      totalCostCents: 6000,
    })
    const placed = await order(fx, 1)
    expect(placed.lines[0].unitPriceCents).toBe(3500)
    expect(placed.lines[0].allocations[0].lotId).toBe(fresh.id)
  })

  test('a presentation other than the default keeps the standard price', async () => {
    const fx = await setupOrders()
    await setPrices(fx.owner, {
      warehouseId: fx.a.id,
      prices: [{ presentationId: fx.piece(fx.water).id, priceCents: 300 }],
    })
    await twoLots(fx)
    const placed = await createOrder(fx.staffA, {
      warehouseId: fx.a.id,
      customerId: fx.customer.id,
      lines: [{ presentationId: fx.piece(fx.water).id, quantity: 5 }],
    })
    expect(placed.lines[0].unitPriceCents).toBe(300)
  })

  test('changing the standard price after receiving makes the next order and preview use the new price', async () => {
    const fx = await setupOrders()
    await standard(fx, 3500)
    await twoLots(fx)
    expect((await order(fx, 1)).lines[0].unitPriceCents).toBe(3500)
    await standard(fx, 4200)
    expect((await preview(fx, 1)).lines[0]).toMatchObject({
      listPriceCents: 4200,
      unitPriceCents: 4200,
    })
    const next = await order(fx, 2)
    expect(next.lines[0]).toMatchObject({
      unitPriceCents: 4200,
      lineTotalCents: 8400,
    })
  })

  test('the counter preview shows the price the order then freezes', async () => {
    const fx = await setupOrders()
    await standard(fx, 3500)
    await twoLots(fx)
    const before = await preview(fx, 10)
    expect(before.lines[0]).toMatchObject({
      listPriceCents: 3500,
      lineTotalCents: 35000,
    })
    const placed = await order(fx, 10)
    expect(placed.totalCents).toBe(before.totalCents)
  })
})
