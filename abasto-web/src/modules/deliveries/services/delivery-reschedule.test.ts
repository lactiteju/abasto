import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import { assignOrdersToRider } from '#/modules/deliveries/services/delivery-assignment'
import { proposePlan } from '#/modules/deliveries/services/delivery-plans'
import {
  setDeliveryReady,
  setOrdersReady,
} from '#/modules/deliveries/services/delivery-ready'
import { moveOrdersToDay } from '#/modules/deliveries/services/delivery-reschedule'
import { addDays } from '#/modules/deliveries/lib/delivery-date'
import { businessDate } from '#/modules/orders/services/clock'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import { cancelOrder } from '#/modules/orders/services/order-actions'
import {
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import { createRider } from '#/modules/riders/services/riders'
import type { RoutingProvider } from '#/modules/routes/services/routing'
import {
  grantStoreAccess,
  requireCustomer,
} from '#/modules/store/services/store-access'

const errorOf = (call: Promise<unknown>): Promise<Error & { code: string }> =>
  call.then(
    () => {
      throw new Error('Expected the call to be rejected.')
    },
    (error: Error & { code: string }) => error,
  )

beforeEach(() => {
  useClock(() => new Date())
  return resetDatabase(db)
})
afterEach(() => useClock(null))

const line = { type: 'LineString' as const, coordinates: [[-99, 19]] }
const fake: RoutingProvider = {
  optimize: async (_start, points) => ({
    order: points.map((_, i) => points.length - 1 - i),
    geometry: line,
    distanceKm: 10,
    durationMin: 20,
  }),
  follow: async () => ({ geometry: line, distanceKm: 11, durationMin: 22 }),
}

const warehouseAt = { latitude: 19.4326, longitude: -99.1332 }
const spots = [
  { latitude: 19.4426, longitude: -99.1332 },
  { latitude: 19.4436, longitude: -99.1332 },
  { latitude: 19.4226, longitude: -99.1332 },
]

async function setup() {
  const fx = await setupOrders()
  await receive(fx, { productId: fx.milkBox.id, quantity: 100 })
  await grantStoreAccess(fx.owner, {
    customerId: fx.customer.id,
    email: 'norte@cliente.test',
    password: 'cliente-123',
  })
  const shopper = await requireCustomer(
    await signIn('norte@cliente.test', 'cliente-123'),
  )
  await setWarehouseDelivery(fx.owner, {
    warehouseId: fx.a.id,
    ...warehouseAt,
    rings: [{ maxKm: 8, feeCents: 2500 }],
  })
  await setDeliveryEnabled(fx.owner, true)
  const luis = await createRider(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Luis',
  })
  const marta = await createRider(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Marta',
  })
  const place = (point: (typeof spots)[number], quantity = 1) =>
    placeDeliveryOrder(shopper, {
      warehouseId: fx.a.id,
      lines: [
        { presentationId: fx.pieceId, quantity },
        { presentationId: fx.boxId, quantity: 1 },
      ],
      delivery: {
        address: 'Calle Hidalgo 34, Centro',
        references: '',
        phone: '5512345678',
        ...point,
      },
    })
  const orderIds = [
    await place(spots[0]),
    await place(spots[1]),
    await place(spots[2], 2),
  ]
  const date = (
    await db
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, orderIds[0]))
  )[0].deliveryDate
  return { ...fx, luis, marta, orderIds, date }
}
type Fx = Awaited<ReturnType<typeof setup>>

const ready = (fx: Fx, orderId: string) =>
  setDeliveryReady(fx.staffA, { orderId, ready: true })
const assign = (fx: Fx, riderId: string, orderIds: string[]) =>
  assignOrdersToRider(
    fx.staffA,
    { warehouseId: fx.a.id, date: fx.date, riderId, orderIds },
    fake,
  )
const deliveryOf = async (orderId: string) =>
  (
    await db
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, orderId))
  )[0]

const rowsOf = () =>
  db.select().from(orderDeliveries).orderBy(orderDeliveries.orderId)
const bulk = (fx: Fx, orderIds: string[], value = true) =>
  setOrdersReady(fx.staffA, {
    warehouseId: fx.a.id,
    orderIds,
    ready: value,
  })
const move = (fx: Fx, orderIds: string[], date: string) =>
  moveOrdersToDay(fx.staffA, { warehouseId: fx.a.id, orderIds, date })

/** Rejects with that code and message and leaves every delivery row as it was. */
async function rejected(
  call: () => Promise<unknown>,
  code: string,
  message: string,
) {
  const before = await rowsOf()
  const error = await errorOf(call())
  expect({ code: error.code, message: error.message }).toEqual({
    code,
    message,
  })
  expect(await rowsOf()).toEqual(before)
}

const missing = 'No encontramos alguno de los pedidos.'

describe('setOrdersReady', () => {
  test('marks and unmarks the batch once per order', async () => {
    const fx = await setup()
    const [a, b, c] = fx.orderIds
    expect(await bulk(fx, [a, b, a])).toEqual({ count: 2 })
    expect((await deliveryOf(a)).readyAt).not.toBeNull()
    expect((await deliveryOf(b)).readyBy).toBe(fx.staffA.userId)
    expect((await deliveryOf(c)).readyAt).toBeNull()
    expect(await bulk(fx, [a, b], false)).toEqual({ count: 2 })
    expect(await deliveryOf(a)).toMatchObject({ readyAt: null, readyBy: null })
  })

  test('one order with a rider or closed leaves the whole batch untouched', async () => {
    const fx = await setup()
    const [a, b, c] = fx.orderIds
    await ready(fx, b)
    await assign(fx, fx.luis.id, [b])
    await rejected(
      () => bulk(fx, [a, b]),
      'conflict',
      'Este pedido ya salió con un repartidor.',
    )
    await cancelOrder(fx.staffA, c)
    await rejected(
      () => bulk(fx, [a, c]),
      'conflict',
      'Solo se puede revisar un pedido pendiente.',
    )
  })

  test('unknown orders and orders of another warehouse are not found', async () => {
    const fx = await setup()
    const [a] = fx.orderIds
    await rejected(
      () => bulk(fx, [a, crypto.randomUUID()]),
      'not_found',
      missing,
    )
    await rejected(() => bulk(fx, [a, 'x']), 'not_found', missing)
    await rejected(
      () =>
        setOrdersReady(fx.owner, {
          warehouseId: fx.b.id,
          orderIds: [a],
          ready: true,
        }),
      'not_found',
      missing,
    )
  })

  test('takes 1 to 100 orders', async () => {
    const fx = await setup()
    await rejected(() => bulk(fx, []), 'invalid', 'Elige al menos un pedido.')
    await rejected(
      () =>
        bulk(
          fx,
          Array.from({ length: 101 }, () => crypto.randomUUID()),
        ),
      'invalid',
      'Son demasiados pedidos a la vez.',
    )
  })

  test('needs access to the warehouse', async () => {
    const fx = await setup()
    const before = await rowsOf()
    expect(
      (
        await errorOf(
          setOrdersReady(fx.managerB, {
            warehouseId: fx.a.id,
            orderIds: fx.orderIds,
            ready: true,
          }),
        )
      ).code,
    ).toBe('forbidden')
    expect(await rowsOf()).toEqual(before)
  })
})

describe('moveOrdersToDay', () => {
  test('moves the orders to today or later, keeping Listo', async () => {
    const fx = await setup()
    const [a, b, c] = fx.orderIds
    await ready(fx, a)
    const { readyAt } = await deliveryOf(a)
    const later = addDays(businessDate(), 5)
    expect(await move(fx, [a, b, a], later)).toEqual({ count: 2, date: later })
    expect(await deliveryOf(a)).toMatchObject({
      deliveryDate: later,
      readyAt,
      readyBy: fx.staffA.userId,
      status: 'Pendiente',
    })
    expect((await deliveryOf(b)).deliveryDate).toBe(later)
    expect((await deliveryOf(c)).deliveryDate).toBe(fx.date)
    expect((await move(fx, [a], businessDate())).date).toBe(businessDate())
  })

  test('rejects a past or invalid day', async () => {
    const fx = await setup()
    const [a] = fx.orderIds
    await rejected(
      () => move(fx, [a], addDays(businessDate(), -1)),
      'invalid',
      'Elige un día de hoy en adelante.',
    )
    for (const date of ['', 'mañana', '2099-02-31']) {
      await rejected(() => move(fx, [a], date), 'invalid', 'Elige una fecha.')
    }
  })

  test('one order with a rider or closed leaves the whole batch untouched', async () => {
    const fx = await setup()
    const [a, b, c] = fx.orderIds
    const later = addDays(businessDate(), 5)
    const gone = 'Algún pedido ya no está pendiente. Actualiza la lista.'
    await ready(fx, b)
    await assign(fx, fx.luis.id, [b])
    await rejected(() => move(fx, [a, b], later), 'conflict', gone)
    await cancelOrder(fx.staffA, c)
    await rejected(() => move(fx, [a, c], later), 'conflict', gone)
    await rejected(
      () => move(fx, [a, crypto.randomUUID()], later),
      'not_found',
      missing,
    )
    await rejected(
      () => move(fx, [], later),
      'invalid',
      'Elige al menos un pedido.',
    )
    await rejected(
      () =>
        moveOrdersToDay(fx.owner, {
          warehouseId: fx.b.id,
          orderIds: [a],
          date: later,
        }),
      'not_found',
      missing,
    )
  })

  test('needs access to the warehouse', async () => {
    const fx = await setup()
    const before = await rowsOf()
    expect(
      (
        await errorOf(
          moveOrdersToDay(fx.managerB, {
            warehouseId: fx.a.id,
            orderIds: fx.orderIds,
            date: addDays(businessDate(), 5),
          }),
        )
      ).code,
    ).toBe('forbidden')
    expect(await rowsOf()).toEqual(before)
  })

  test('an order left in a draft plan can be assigned on its new day', async () => {
    const fx = await setup()
    const [a] = fx.orderIds
    await ready(fx, a)
    await proposePlan(
      fx.staffA,
      { warehouseId: fx.a.id, date: fx.date, riderIds: [fx.luis.id] },
      fake,
    )
    const later = addDays(fx.date, 3)
    await move(fx, [a], later)
    const plan = await assign({ ...fx, date: later }, fx.luis.id, [a])
    expect(plan.runs[0].stops.map((s) => s.orderId)).toEqual([a])
  })
})
