import { beforeEach, describe, expect, test } from 'bun:test'
import {
  appConfigSchema,
  apiErrorSchema,
  cartPreviewSchema,
  catalogSchema,
  meSchema,
  orderSchema,
  ordersSchema,
  placeOrderRequestSchema,
  warehousesSchema,
} from '@abasto/store-contracts'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import {
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import {
  getBuyAgain,
  getCatalog,
  getConfig,
  getMe,
  getOrders,
  getWarehouses,
  postCancelOrder,
  postCartPreview,
  postOrder,
} from '#/modules/store/server/mobile-endpoints'
import { grantStoreAccess } from '#/modules/store/services/store-access'

beforeEach(() => {
  useClock(() => new Date())
  return resetDatabase(db)
})

const url = (path: string) => `http://localhost:3000/api/mobile/v1${path}`

async function setup() {
  const fx = await setupOrders()
  await receive(fx, { productId: fx.milkBox.id, quantity: 50 })
  await grantStoreAccess(fx.owner, {
    customerId: fx.customer.id,
    email: 'norte@cliente.test',
    password: 'cliente-123',
  })
  const auth = await signIn('norte@cliente.test', 'cliente-123')
  const get = (path: string) => new Request(url(path), { headers: auth })
  const post = (path: string, body: unknown) =>
    new Request(url(path), {
      method: 'POST',
      headers: new Headers({
        cookie: auth.get('cookie') ?? '',
        'content-type': 'application/json',
      }),
      body: JSON.stringify(body),
    })
  return { ...fx, get, post }
}

describe('contract parsing', () => {
  test('rejects a malformed order and accepts a notes-less one', () => {
    expect(
      placeOrderRequestSchema.safeParse({ warehouseId: 'w', lines: 3 }).success,
    ).toBe(false)
    expect(
      placeOrderRequestSchema.safeParse({
        warehouseId: 'w',
        lines: [{ presentationId: 'p', quantity: 1 }],
      }).success,
    ).toBe(true)
  })
})

describe('auth', () => {
  test('config is public', async () => {
    const response = await getConfig(new Request(url('/config')))
    expect(response.status).toBe(200)
    expect(appConfigSchema.parse(await response.json()).features).toEqual({
      delivery: false,
      selfRegistration: false,
      incidents: false,
    })
  })

  test('every other endpoint answers 401 without a session', async () => {
    const calls = [
      getMe(new Request(url('/me'))),
      getOrders(new Request(url('/orders'))),
      getBuyAgain(new Request(url('/buy-again?warehouseId=x'))),
      postCartPreview(new Request(url('/cart/preview'), { method: 'POST' })),
      postOrder(new Request(url('/orders'), { method: 'POST' })),
      postCancelOrder(
        new Request(url('/orders/x/cancel'), { method: 'POST' }),
        'x',
      ),
    ]
    for (const response of await Promise.all(calls)) {
      expect(response.status).toBe(401)
      expect(apiErrorSchema.parse(await response.json()).error.code).toBe(
        'unauthorized',
      )
    }
  })
})

describe('endpoints', () => {
  test('me, warehouses and catalog', async () => {
    const fx = await setup()
    expect(meSchema.parse(await (await getMe(fx.get('/me'))).json())).toEqual({
      customerId: fx.customer.id,
      customerName: 'Distribuidora Norte',
    })
    expect(
      warehousesSchema.parse(
        await (await getWarehouses(fx.get('/warehouses'))).json(),
      ),
    ).toEqual([{ id: fx.a.id, name: fx.a.name }])
    const catalog = catalogSchema.parse(
      await (
        await getCatalog(fx.get(`/catalog?warehouseId=${fx.a.id}`))
      ).json(),
    )
    expect(catalog.map((p) => p.name)).toEqual(['Leche entera 1L'])
  })

  test('catalog without warehouseId is 422', async () => {
    const fx = await setup()
    const response = await getCatalog(fx.get('/catalog'))
    expect(response.status).toBe(422)
  })

  test('catalog of an unknown warehouse is 404', async () => {
    const fx = await setup()
    const response = await getCatalog(
      fx.get('/catalog?warehouseId=00000000-0000-4000-8000-000000000000'),
    )
    expect(response.status).toBe(404)
  })

  test('preview, place, list, buy-again and cancel', async () => {
    const fx = await setup()
    const cart = {
      warehouseId: fx.a.id,
      lines: [{ presentationId: fx.pieceId, quantity: 2 }],
    }
    const preview = cartPreviewSchema.parse(
      await (await postCartPreview(fx.post('/cart/preview', cart))).json(),
    )
    expect(preview.totalCents).toBe(2000)

    const placed = await postOrder(
      fx.post('/orders', { ...cart, notes: 'hola' }),
    )
    expect(placed.status).toBe(200)
    const order = orderSchema.parse(await placed.json())
    expect(order.status).toBe('Reservado')
    expect(order.totalCents).toBe(2000)

    const list = ordersSchema.parse(
      await (await getOrders(fx.get('/orders'))).json(),
    )
    expect(list.map((o) => o.id)).toEqual([order.id])

    const again = catalogSchema.parse(
      await (
        await getBuyAgain(fx.get(`/buy-again?warehouseId=${fx.a.id}`))
      ).json(),
    )
    expect(again.map((p) => p.id)).toEqual([fx.milkBox.id])

    const cancelled = orderSchema.parse(
      await (
        await postCancelOrder(
          fx.post(`/orders/${order.id}/cancel`, {}),
          order.id,
        )
      ).json(),
    )
    expect(cancelled.status).toBe('Cancelado')
    const second = await postCancelOrder(
      fx.post(`/orders/${order.id}/cancel`, {}),
      order.id,
    )
    expect(second.status).toBe(409)
  })

  test('a malformed body is 422', async () => {
    const fx = await setup()
    const response = await postOrder(
      fx.post('/orders', { warehouseId: fx.a.id }),
    )
    expect(response.status).toBe(422)
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe(
      'invalid',
    )
  })
})
