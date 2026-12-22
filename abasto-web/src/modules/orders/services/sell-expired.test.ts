import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { cashMovements } from '#/modules/cash/db/schema'
import { lots, stockMovements } from '#/modules/inventory/db/schema'
import { getWarehouseStock } from '#/modules/inventory/services/stock-reads'
import { orders } from '#/modules/orders/db/schema'
import { createOrder, reserveOrder } from '#/modules/orders/services/orders'
import { sellNow } from '#/modules/orders/services/sell-now'
import {
  errorOf,
  payCash,
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'

beforeEach(() => resetDatabase(db))
afterEach(() => useClock(null))

const short = 'No hay suficiente existencia disponible de Leche entera 1L.'

/** An expired lot of 10 pieces, received before a current lot of 4. */
async function setup() {
  const fx = await setupOrders()
  const expired = await receive(fx, {
    productId: fx.milkBox.id,
    quantity: 10,
    expiresOn: '2020-01-01',
  })
  const current = await receive(fx, {
    productId: fx.milkBox.id,
    quantity: 4,
    expiresOn: '2099-01-01',
  })
  const order = (quantity: number) => ({
    warehouseId: fx.a.id,
    customerId: fx.customer.id,
    lines: [{ presentationId: fx.pieceId, quantity }],
  })
  const sell = (quantity: number, confirmExpired?: boolean) =>
    sellNow(
      fx.staffA,
      {
        ...order(quantity),
        expectedTotalCents: quantity * 1000,
        confirmExpired,
      },
      payCash,
    )
  const onHand = async (id: string) => {
    const [lot] = await db.select().from(lots).where(eq(lots.id, id))
    return { onHand: lot.onHand, reserved: lot.reserved }
  }
  const untouched = async () => {
    expect(await onHand(expired.id)).toEqual({ onHand: 10, reserved: 0 })
    expect(await onHand(current.id)).toEqual({ onHand: 4, reserved: 0 })
    expect(await db.select().from(orders)).toEqual([])
    expect(await db.select().from(cashMovements)).toEqual([])
  }
  return { fx, expired, current, order, sell, onHand, untouched }
}

describe('selling past-expiry stock at the counter', () => {
  test('confirmed: current lots go first, the expired lot covers the rest', async () => {
    const { expired, current, sell, onHand } = await setup()
    const sold = await sell(6, true)
    expect(sold).toMatchObject({ status: 'Recogido', totalCents: 6000 })
    expect(await onHand(current.id)).toEqual({ onHand: 0, reserved: 0 })
    expect(await onHand(expired.id)).toEqual({ onHand: 8, reserved: 0 })
    const moved = await db
      .select({
        lotId: stockMovements.lotId,
        quantity: stockMovements.quantity,
      })
      .from(stockMovements)
      .where(eq(stockMovements.reference, sold.id))
    expect(new Map(moved.map((m) => [m.lotId, m.quantity]))).toEqual(
      new Map([
        [current.id, -4],
        [expired.id, -2],
      ]),
    )
  })

  test('confirmed: never sells more than what is on hand', async () => {
    const { sell, untouched } = await setup()
    expect(await errorOf(() => sell(15, true))).toMatchObject({
      code: 'conflict',
      message: short,
    })
    await untouched()
  })

  test('without confirmation expired stock is refused and nothing is written', async () => {
    const { sell, untouched } = await setup()
    expect(await errorOf(() => sell(6))).toMatchObject({
      code: 'conflict',
      message: short,
    })
    await untouched()
  })

  test('reservations of the counter and the store still refuse it', async () => {
    const { fx, order, untouched } = await setup()
    for (const attempt of [
      () => createOrder(fx.staffA, order(6)),
      () =>
        reserveOrder(
          { createdBy: fx.staffA.userId, source: 'store' },
          order(6),
        ),
    ]) {
      expect(await errorOf(attempt)).toMatchObject({ message: short })
    }
    await untouched()
  })

  test('the stock read tells expired units apart from the available ones', async () => {
    const { fx } = await setup()
    const row = (await getWarehouseStock(fx.staffA, fx.a.id)).find(
      (item) => item.productId === fx.milkBox.id,
    )
    expect(row).toMatchObject({
      onHand: 14,
      available: 4,
      expired: 10,
      expiredAvailable: 10,
    })
  })
})
