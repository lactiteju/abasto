import { beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import { createProduct } from '#/modules/catalog/services/products'
import { createCustomer } from '#/modules/customers/services/customers'
import { createOrder } from '#/modules/orders/services/orders'
import {
  advance,
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import type { OrdersFixture } from '#/modules/orders/services/testing'
import { setPrices } from '#/modules/pricing/services/prices'
import { buyAgainLimit, listBuyAgain } from '#/modules/store/services/buy-again'
import { placeStoreOrder } from '#/modules/store/services/storefront'
import {
  grantStoreAccess,
  requireCustomer,
} from '#/modules/store/services/store-access'

beforeEach(() => {
  useClock(() => new Date())
  return resetDatabase(db)
})

async function setup() {
  const fx = await setupOrders()
  await grantStoreAccess(fx.owner, {
    customerId: fx.customer.id,
    email: 'norte@cliente.test',
    password: 'cliente-123',
  })
  const shopper = await requireCustomer(
    await signIn('norte@cliente.test', 'cliente-123'),
  )
  return { ...fx, shopper }
}

/** A published, priced product with stock in warehouse A; returns its piece id. */
async function stockedProduct(
  fx: OrdersFixture,
  name: string,
  published = true,
) {
  const product = await createProduct(fx.owner, {
    name,
    sku:
      name.slice(0, 3).toUpperCase() + Math.random().toString(36).slice(2, 6),
    category: 'Lácteos',
    unit: 'piezas',
    published,
    presentations: [{ name: 'Pieza', factor: 1 }],
    defaultIndex: 0,
  })
  const presentationId = product.presentations[0].id
  await setPrices(fx.owner, {
    warehouseId: fx.a.id,
    prices: [{ presentationId, priceCents: 500 }],
  })
  await receive(fx, { productId: product.id, quantity: 20 })
  return { id: product.id, presentationId }
}

const order = (fx: Awaited<ReturnType<typeof setup>>, presentationId: string) =>
  placeStoreOrder(fx.shopper, {
    warehouseId: fx.a.id,
    lines: [{ presentationId, quantity: 1 }],
  })

describe('listBuyAgain', () => {
  test('is empty for a customer who never ordered', async () => {
    const fx = await setup()
    await receive(fx, { productId: fx.milkBox.id, quantity: 20 })
    expect(await listBuyAgain(fx.shopper, fx.a.id)).toEqual([])
  })

  test('lists distinct ordered products, most recently ordered first, shaped like the catalog', async () => {
    const fx = await setup()
    await receive(fx, { productId: fx.milkBox.id, quantity: 50 })
    const cream = await stockedProduct(fx, 'Crema')
    await order(fx, fx.pieceId)
    advance(1)
    await order(fx, cream.presentationId)
    expect(
      (await listBuyAgain(fx.shopper, fx.a.id)).map((p) => p.name),
    ).toEqual(['Crema', 'Leche entera 1L'])
    advance(1)
    await order(fx, fx.pieceId)
    const again = await listBuyAgain(fx.shopper, fx.a.id)
    expect(again.map((p) => p.name)).toEqual(['Leche entera 1L', 'Crema'])
    expect(again[0].presentations.map((p) => p.name)).toEqual(['Pieza', 'Caja'])
    expect(again[0].presentations[0].priceCents).toBe(1000)
  })

  test('ignores other customers orders and products no longer sellable', async () => {
    const fx = await setup()
    await receive(fx, { productId: fx.milkBox.id, quantity: 50 })
    const other = await createCustomer(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Otro',
    })
    const cream = await stockedProduct(fx, 'Crema')
    await createOrder(fx.staffA, {
      warehouseId: fx.a.id,
      customerId: other.id,
      lines: [{ presentationId: cream.presentationId, quantity: 1 }],
    })
    await order(fx, fx.pieceId)
    expect(
      (await listBuyAgain(fx.shopper, fx.a.id)).map((p) => p.name),
    ).toEqual(['Leche entera 1L'])
    // Another warehouse has no prices for it: nothing to offer there.
    expect(await listBuyAgain(fx.shopper, fx.b.id)).toEqual([])
  })

  test(`returns at most ${buyAgainLimit} products`, async () => {
    const fx = await setup()
    for (let i = 0; i < buyAgainLimit + 2; i++) {
      const product = await stockedProduct(fx, `Producto ${i}`)
      await order(fx, product.presentationId)
      advance(1)
    }
    const list = await listBuyAgain(fx.shopper, fx.a.id)
    expect(list).toHaveLength(buyAgainLimit)
    expect(list[0].name).toBe(`Producto ${buyAgainLimit + 1}`)
  })
})
