import { createRateLimiter } from '#/lib/rate-limit'
import { beforeEach, describe, expect, test } from 'bun:test'
import {
  appConfigSchema,
  apiErrorSchema,
  cartPreviewSchema,
  catalogSchema,
  categoriesSchema,
  featuredSchema,
  deliveryQuoteSchema,
  incidentSchema,
  incidentsSchema,
  meSchema,
  orderSchema,
  ordersSchema,
  placeOrderRequestSchema,
  registrationSchema,
  warehousesSchema,
} from '@abasto/store-contracts'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import {
  createCategory,
  moveCategory,
} from '#/modules/catalog/services/categories'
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
  getCategories,
  getConfig,
  getFeatured,
  getMe,
  getOrders,
  getRegistration,
  getIncidents,
  getRegistrationWarehouses,
  incidentPoster,
  getWarehouses,
  deleteDevice,
  postCancelOrder,
  postDevice,
  postCartPreview,
  postDeliveryQuote,
  postOrder,
  registrationPoster,
} from '#/modules/store/server/mobile-endpoints'
import {
  assignRider,
  markOnTheWay,
} from '#/modules/deliveries/services/deliveries'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import { createRider } from '#/modules/riders/services/riders'
import { pickupOrder } from '#/modules/orders/services/order-actions'
import { customers } from '#/modules/customers/db/schema'
import { pushDevices } from '#/modules/notifications/db/schema'
import { registrationRequests } from '#/modules/registrations/db/schema'
import {
  getCustomerContact,
  grantStoreAccess,
} from '#/modules/store/services/store-access'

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

describe('categories and featured', () => {
  test('require a customer session', async () => {
    for (const response of [
      await getCategories(new Request(url('/categories'))),
      await getFeatured(new Request(url('/featured?warehouseId=x'))),
    ]) {
      expect(response.status).toBe(401)
    }
  })

  test('categories come in display order; featured lists sold products', async () => {
    const fx = await setup()
    const second = await createCategory(fx.owner, {
      name: 'Bebidas',
      icon: 'beverages',
    })
    await createCategory(fx.owner, { name: 'Lácteos', icon: 'dairy' })
    await moveCategory(fx.owner, second.id, 'down')
    const categories = await getCategories(fx.get('/categories'))
    expect(categories.status).toBe(200)
    expect(categoriesSchema.parse(await categories.json())).toEqual([
      { name: 'Lácteos', icon: 'dairy' },
      { name: 'Bebidas', icon: 'beverages' },
    ])

    const path = `/featured?warehouseId=${fx.a.id}`
    expect(
      featuredSchema.parse(await (await getFeatured(fx.get(path))).json()),
    ).toEqual([])
    await postOrder(
      fx.post('/orders', {
        warehouseId: fx.a.id,
        lines: [{ presentationId: fx.pieceId, quantity: 2 }],
      }),
    )
    expect(
      featuredSchema.parse(await (await getFeatured(fx.get(path))).json()),
    ).toEqual([fx.milkBox.id])
    expect((await getFeatured(fx.get('/featured'))).status).toBe(422)
  })
})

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
      selfRegistration: true,
      incidents: true,
      riderApp: true,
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
      contact: '',
      phone: '',
      locations: [],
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

  test("me carries the customer's own contact data and never the staff notes", async () => {
    const fx = await setup()
    await db
      .update(customers)
      .set({
        contact: 'Lupita López',
        phone: '722 123 4567',
        addresses: ['Calle Hidalgo 34, Centro'],
        notes: 'Paga tarde',
      })
      .where(eq(customers.id, fx.customer.id))
    expect(await (await getMe(fx.get('/me'))).json()).toEqual({
      customerId: fx.customer.id,
      customerName: 'Distribuidora Norte',
      contact: 'Lupita López',
      phone: '722 123 4567',
      locations: [{ address: 'Calle Hidalgo 34, Centro', photoUrl: null }],
    })
  })

  test('the registration photo goes with its own address', async () => {
    const fx = await setup()
    const setAddresses = (addresses: Array<string>) =>
      db
        .update(customers)
        .set({ addresses })
        .where(eq(customers.id, fx.customer.id))
    const locations = async () =>
      (await getCustomerContact(fx.customer.id, () => ({
        publicUrl: (key) => `https://fotos.test/${key}`,
      }))).locations
    await db.insert(registrationRequests).values({
      businessName: 'Distribuidora Norte',
      contactName: 'Lupita',
      phone: '7221234567',
      email: 'norte@cliente.test',
      address: 'Hidalgo 34',
      warehouseId: fx.a.id,
      photoKey: 'registrations/a.jpg',
      status: 'Aprobada',
      customerId: fx.customer.id,
    })
    const photoUrl = 'https://fotos.test/registrations/a.jpg'
    await setAddresses(['Morelos 108', 'Hidalgo 34'])
    expect(await locations()).toEqual([
      { address: 'Morelos 108', photoUrl: null },
      { address: 'Hidalgo 34', photoUrl },
    ])
    await setAddresses(['Hidalgo 34, Centro'])
    expect(await locations()).toEqual([
      { address: 'Hidalgo 34, Centro', photoUrl },
    ])
    await setAddresses(['Hidalgo 34, Centro', 'Morelos 108'])
    expect((await locations()).map((place) => place.photoUrl)).toEqual([
      null,
      null,
    ])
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

describe('registrations', () => {
  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1,
  ])
  const storage = {
    put: async () => undefined,
    delete: async () => undefined,
    publicUrl: (key: string) => `https://media.test/${key}`,
    keyFromUrl: () => null,
  }
  const form = (warehouseId: string, extra: Record<string, string> = {}) => {
    const body = new FormData()
    const values: Record<string, string> = {
      businessName: 'Abarrotes Lupita',
      contactName: 'Lupita Pérez',
      phone: '7221234567',
      email: 'lupita@correo.test',
      address: 'Calle Hidalgo 34, Centro',
      warehouseId,
      ...extra,
    }
    for (const [key, value] of Object.entries(values)) body.set(key, value)
    body.set('photo', new File([png], 'fachada.png', { type: 'image/png' }))
    return body
  }
  const send = (body: FormData) =>
    registrationPoster(storage)(
      new Request(url('/registrations'), { method: 'POST', body }),
    )

  test('public: list warehouses, submit and read the status without a session', async () => {
    const fx = await setupOrders()
    const list = await getRegistrationWarehouses(
      new Request(url('/registrations/warehouses')),
    )
    expect(warehousesSchema.parse(await list.json()).length).toBeGreaterThan(0)

    const created = await send(form(fx.a.id))
    expect(created.status).toBe(200)
    const registration = registrationSchema.parse(await created.json())
    expect(registration.status).toBe('Pendiente')

    const read = await getRegistration(
      new Request(url(`/registrations/${registration.id}`)),
      registration.id,
    )
    expect(registrationSchema.parse(await read.json()).id).toBe(registration.id)
  })

  test('validation, duplicates and unknown ids', async () => {
    const fx = await setupOrders()
    expect((await send(form(fx.a.id, { phone: '12' }))).status).toBe(422)
    const noPhoto = form(fx.a.id)
    noPhoto.delete('photo')
    expect((await send(noPhoto)).status).toBe(422)
    expect((await send(form(fx.a.id))).status).toBe(200)
    const again = await send(form(fx.a.id))
    expect(again.status).toBe(409)
    expect(apiErrorSchema.parse(await again.json()).error.code).toBe('conflict')
    const missing = await getRegistration(
      new Request(url('/registrations/x')),
      '00000000-0000-4000-8000-000000000000',
    )
    expect(missing.status).toBe(404)
  })

  test('an oversized body is refused before reading it', async () => {
    const fx = await setupOrders()
    const response = await registrationPoster(storage)(
      new Request(url('/registrations'), {
        method: 'POST',
        headers: { 'content-length': String(20 * 1024 * 1024) },
        body: form(fx.a.id),
      }),
    )
    expect(response.status).toBe(422)
  })

  test('a chunked oversized body without content-length is refused', async () => {
    const fx = await setupOrders()
    const chunk = new Uint8Array(1024 * 1024)
    let sent = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ >= 8) controller.close()
        else controller.enqueue(chunk)
      },
    })
    const response = await registrationPoster(storage)(
      new Request(url('/registrations'), {
        method: 'POST',
        headers: { 'content-type': 'multipart/form-data; boundary=x' },
        body,
        duplex: 'half',
      } as RequestInit),
    )
    expect(response.status).toBe(422)
    expect(fx.a.id).toBeTruthy()
  })

  test('registrations are rate limited per IP', async () => {
    const fx = await setupOrders()
    const post = registrationPoster(storage, createRateLimiter(2, 60_000))
    const send = (ip: string) =>
      post(
        new Request(url('/registrations'), {
          method: 'POST',
          headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` },
          body: form(fx.a.id),
        }),
      )
    expect((await send('1.1.1.1')).status).not.toBe(429)
    await send('1.1.1.1')
    const limited = await send('1.1.1.1')
    expect(limited.status).toBe(429)
    expect((await limited.json()).error.code).toBe('rate_limited')
    expect((await send('2.2.2.2')).status).not.toBe(429)
  })
})

describe('incidents', () => {
  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1,
  ])
  const storage = {
    put: async () => undefined,
    delete: async () => undefined,
    publicUrl: (key: string) => `https://media.test/${key}`,
    keyFromUrl: () => null,
  }

  async function pickedUp() {
    const fx = await setup()
    const placed = orderSchema.parse(
      await (
        await postOrder(
          fx.post('/orders', {
            warehouseId: fx.a.id,
            lines: [{ presentationId: fx.pieceId, quantity: 3 }],
          }),
        )
      ).json(),
    )
    await pickupOrder(fx.staffA, placed.id, {
      terms: 'contado',
      tenderedCents: 100_000,
    })
    const [order] = ordersSchema.parse(
      await (await getOrders(fx.get('/orders'))).json(),
    )
    const form = (extra: Record<string, string> = {}, withPhoto = true) => {
      const body = new FormData()
      const values: Record<string, string> = {
        lineId: order.lines[0].id,
        type: 'Dañado',
        quantity: '2',
        description: 'Rotas',
        ...extra,
      }
      for (const [key, value] of Object.entries(values)) body.set(key, value)
      if (withPhoto) {
        body.set('photo', new File([png], 'x.png', { type: 'image/png' }))
      }
      return body
    }
    const send = (
      body: FormData,
      limiter?: ReturnType<typeof createRateLimiter>,
      headers: Record<string, string> = {},
    ) =>
      incidentPoster(
        order.id,
        storage,
        limiter,
      )(
        new Request(url(`/orders/${order.id}/incidents`), {
          method: 'POST',
          headers: {
            cookie: fx.get('/me').headers.get('cookie') ?? '',
            ...headers,
          },
          body,
        }),
      )
    return { fx, order, form, send }
  }

  test('a picked-up order exposes pickedUpAt and line ids; create and list mine', async () => {
    const { fx, order, form, send } = await pickedUp()
    expect(order.status).toBe('Recogido')
    expect(order.pickedUpAt).not.toBeNull()
    const created = await send(form())
    expect(created.status).toBe(200)
    expect(incidentSchema.parse(await created.json()).status).toBe('Abierta')
    const list = incidentsSchema.parse(
      await (await getIncidents(fx.get('/incidents'))).json(),
    )
    expect(list).toHaveLength(1)
    expect(list[0].lineId).toBe(order.lines[0].id)
  })

  test('requires a session, a photo and valid fields; duplicates conflict', async () => {
    const { order, form, send, fx } = await pickedUp()
    const anonymous = await incidentPoster(
      order.id,
      storage,
    )(
      new Request(url(`/orders/${order.id}/incidents`), {
        method: 'POST',
        body: form(),
      }),
    )
    expect(anonymous.status).toBe(401)
    expect((await send(form({}, false))).status).toBe(422)
    expect((await send(form({ quantity: '9' }))).status).toBe(422)
    expect((await send(form({ type: 'Otro' }))).status).toBe(422)
    expect((await send(form())).status).toBe(200)
    expect((await send(form())).status).toBe(409)
    expect((await getIncidents(new Request(url('/incidents')))).status).toBe(
      401,
    )
    expect(fx.a.id).toBeTruthy()
  })

  test('an oversized body is refused', async () => {
    const { form, send } = await pickedUp()
    const response = await send(form(), undefined, {
      'content-length': String(20 * 1024 * 1024),
    })
    expect(response.status).toBe(422)
  })

  test('incident creation is rate limited per customer', async () => {
    const { form, send } = await pickedUp()
    const limiter = createRateLimiter(1, 60_000)
    expect((await send(form(), limiter)).status).toBe(200)
    const limited = await send(form(), limiter)
    expect(limited.status).toBe(429)
    expect((await limited.json()).error.code).toBe('rate_limited')
  })
})

describe('home delivery (dormant)', () => {
  const point = { lat: 19.4426, lng: -99.1332 }
  const delivery = {
    address: 'Calle Hidalgo 34, Centro',
    references: 'Cortina lateral',
    phone: '55 1234 5678',
    ...point,
    cashTenderedCents: 10_000,
  }

  async function withDelivery(enabled: boolean) {
    const fx = await setup()
    await setWarehouseDelivery(fx.owner, {
      warehouseId: fx.a.id,
      latitude: 19.4326,
      longitude: -99.1332,
      rings: [{ maxKm: 2, feeCents: 2500 }],
    })
    if (enabled) await setDeliveryEnabled(fx.owner, true)
    return fx
  }

  const cart = (fx: { a: { id: string }; pieceId: string }) => ({
    warehouseId: fx.a.id,
    lines: [{ presentationId: fx.pieceId, quantity: 3 }],
  })

  test('config reads the setting', async () => {
    const fx = await withDelivery(true)
    const config = appConfigSchema.parse(
      await (await getConfig(new Request(url('/config')))).json(),
    )
    expect(config.features.delivery).toBe(true)
    await setDeliveryEnabled(fx.owner, false)
    const off = appConfigSchema.parse(
      await (await getConfig(new Request(url('/config')))).json(),
    )
    expect(off.features.delivery).toBe(false)
  })

  test('with the flag off the quote and a delivery order are 409 and pickup is untouched', async () => {
    const fx = await withDelivery(false)
    const quote = await postDeliveryQuote(
      fx.post('/delivery/quote', { warehouseId: fx.a.id, ...point }),
    )
    expect(quote.status).toBe(409)
    const placed = await postOrder(
      fx.post('/orders', { ...cart(fx), fulfillment: 'delivery', delivery }),
    )
    expect(placed.status).toBe(409)
    const pickup = await postOrder(fx.post('/orders', cart(fx)))
    expect(pickup.status).toBe(200)
    expect(orderSchema.parse(await pickup.json())).toMatchObject({
      fulfillment: 'pickup',
      delivery: null,
      totalCents: 3000,
    })
  })

  test('quote needs a session and returns distance and fee or out of range', async () => {
    const fx = await withDelivery(true)
    expect(
      (
        await postDeliveryQuote(
          new Request(url('/delivery/quote'), { method: 'POST' }),
        )
      ).status,
    ).toBe(401)
    const inRange = deliveryQuoteSchema.parse(
      await (
        await postDeliveryQuote(
          fx.post('/delivery/quote', { warehouseId: fx.a.id, ...point }),
        )
      ).json(),
    )
    expect(inRange).toMatchObject({ inRange: true, feeCents: 2500, maxKm: 2 })
    expect(inRange.cutoff).toBe('20:00')
    expect(inRange.deliveryDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const out = deliveryQuoteSchema.parse(
      await (
        await postDeliveryQuote(
          fx.post('/delivery/quote', {
            warehouseId: fx.a.id,
            lat: 20.5,
            lng: -99.1332,
          }),
        )
      ).json(),
    )
    expect(out).toMatchObject({ inRange: false, feeCents: null })
    expect(
      (
        await postDeliveryQuote(
          fx.post('/delivery/quote', {
            warehouseId: fx.a.id,
            lat: 200,
            lng: 0,
          }),
        )
      ).status,
    ).toBe(422)
  })

  test('places a delivery order and tracks it through the rider', async () => {
    const fx = await withDelivery(true)
    const missing = await postOrder(
      fx.post('/orders', { ...cart(fx), fulfillment: 'delivery' }),
    )
    expect(missing.status).toBe(422)
    const placed = await postOrder(
      fx.post('/orders', { ...cart(fx), fulfillment: 'delivery', delivery }),
    )
    expect(placed.status).toBe(200)
    const order = orderSchema.parse(await placed.json())
    expect(order).toMatchObject({
      fulfillment: 'delivery',
      status: 'Reservado',
      totalCents: 5500,
      delivery: {
        status: 'Pendiente',
        feeCents: 2500,
        riderName: null,
        cashTenderedCents: 10_000,
        deliveryDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        cancelableUntil: expect.any(String),
        phone: '5512345678',
      },
    })
    const rider = await createRider(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Carlos',
    })
    await assignRider(fx.staffA, { orderId: order.id, riderId: rider.id })
    await markOnTheWay(fx.staffA, order.id)
    const [tracked] = ordersSchema.parse(
      await (await getOrders(fx.get('/orders'))).json(),
    )
    expect(tracked.delivery).toMatchObject({
      status: 'En camino',
      riderName: 'Carlos',
    })
    expect(tracked.delivery?.onTheWayAt).toBeTruthy()
  })
})

describe('push devices', () => {
  const token = 'ExponentPushToken[cccccccccccccccccccccc]'

  test('POST /devices attaches the token; DELETE detaches it; both need a session', async () => {
    const fx = await setup()
    const anonymous = await postDevice(
      new Request(url('/devices'), { method: 'POST' }),
    )
    expect(anonymous.status).toBe(401)

    const created = await postDevice(
      fx.post('/devices', { token, platform: 'android' }),
    )
    expect(created.status).toBe(200)
    expect(await created.json()).toEqual({ ok: true })
    expect(await db.select().from(pushDevices)).toMatchObject([
      { token, platform: 'android', disabled: false },
    ])

    const headers = new Headers({
      cookie: fx.get('/me').headers.get('cookie') ?? '',
    })
    const removed = await deleteDevice(
      new Request(url(`/devices/${encodeURIComponent(token)}`), {
        method: 'DELETE',
        headers,
      }),
      token,
    )
    expect(removed.status).toBe(200)
    expect((await db.select().from(pushDevices))[0].disabled).toBe(true)
  })

  test('rejects a malformed token or platform', async () => {
    const fx = await setup()
    const bad = await postDevice(
      fx.post('/devices', { token: 'nope', platform: 'android' }),
    )
    expect(bad.status).toBe(422)
    const badPlatform = await postDevice(
      fx.post('/devices', { token, platform: 'web' }),
    )
    expect(badPlatform.status).toBe(422)
    expect(await db.select().from(pushDevices)).toHaveLength(0)
  })
})
