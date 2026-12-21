import { beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { products } from '#/modules/catalog/db/schema'
import { orders } from '#/modules/orders/db/schema'
import { cancelOrder } from '#/modules/orders/services/order-actions'
import { createOrder } from '#/modules/orders/services/orders'
import {
  errorOf,
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import { listFeaturedProductIds } from '#/modules/store/services/featured'

beforeEach(() => {
  useClock(() => new Date())
  return resetDatabase(db)
})

async function setup() {
  const fx = await setupOrders()
  await receive(fx, { productId: fx.milkBox.id, quantity: 100 })
  await receive(fx, { productId: fx.cola.id, quantity: 100 })
  const { setPrices } = await import('#/modules/pricing/services/prices')
  const colaPiece = fx.piece(fx.cola).id
  await setPrices(fx.owner, {
    warehouseId: fx.a.id,
    prices: [{ presentationId: colaPiece, priceCents: 500 }],
  })
  const order = (presentationId: string, quantity: number) =>
    createOrder(fx.staffA, {
      warehouseId: fx.a.id,
      customerId: fx.customer.id,
      lines: [{ presentationId, quantity }],
    })
  return { ...fx, colaPiece, order }
}

describe('listFeaturedProductIds', () => {
  test('ranks by pieces sold, not by lines or presentations', async () => {
    const fx = await setup()
    await fx.order(fx.colaPiece, 5)
    await fx.order(fx.colaPiece, 5)
    await fx.order(fx.boxId, 1)
    expect(await listFeaturedProductIds(fx.a.id)).toEqual([
      fx.milkBox.id,
      fx.cola.id,
    ])
  })

  test('leaves out cancelled, expired, older than 90 days, unpublished and archived', async () => {
    const fx = await setup()
    const cancelled = await fx.order(fx.colaPiece, 50)
    await cancelOrder(fx.staffA, cancelled.id)
    expect(await listFeaturedProductIds(fx.a.id)).toEqual([])

    const sold = await fx.order(fx.colaPiece, 1)
    const set = (values: Partial<typeof orders.$inferInsert>) =>
      db.update(orders).set(values).where(eq(orders.id, sold.id))
    await set({ expiresAt: new Date(Date.now() - 1000) })
    expect(await listFeaturedProductIds(fx.a.id)).toEqual([])
    await set({ status: 'Vencido' })
    expect(await listFeaturedProductIds(fx.a.id)).toEqual([])
    await set({ status: 'Recogido' })
    expect(await listFeaturedProductIds(fx.a.id)).toEqual([fx.cola.id])
    await set({ createdAt: new Date(Date.now() - 91 * 86_400_000) })
    expect(await listFeaturedProductIds(fx.a.id)).toEqual([])
    await set({ createdAt: new Date() })
    const product = (values: Partial<typeof products.$inferInsert>) =>
      db.update(products).set(values).where(eq(products.id, fx.cola.id))
    await product({ published: false })
    expect(await listFeaturedProductIds(fx.a.id)).toEqual([])
    await product({ published: true, archivedAt: new Date() })
    expect(await listFeaturedProductIds(fx.a.id)).toEqual([])
  })

  test('only counts the asked warehouse and refuses an unknown one', async () => {
    const fx = await setup()
    await fx.order(fx.colaPiece, 1)
    expect(await listFeaturedProductIds(fx.b.id)).toEqual([])
    const error = await errorOf(() =>
      listFeaturedProductIds(crypto.randomUUID()),
    )
    expect(error.code).toBe('not_found')
  })
})
