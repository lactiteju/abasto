import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import { assignOrdersToRider } from '#/modules/deliveries/services/delivery-assignment'
import { listDeliveryDays } from '#/modules/deliveries/services/delivery-days'
import { listDeliveryOrders } from '#/modules/deliveries/services/delivery-orders'
import { setDeliveryReady } from '#/modules/deliveries/services/delivery-ready'
import { getEntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import { orders } from '#/modules/orders/db/schema'
import { cancelOrder } from '#/modules/orders/services/order-actions'
import {
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import { businessDate } from '#/modules/orders/services/clock'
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

const daysOf = (fx: Fx) => listDeliveryDays(fx.staffA, { warehouseId: fx.a.id })
const onDay = (orderId: string, deliveryDate: string) =>
  db
    .update(orderDeliveries)
    .set({ deliveryDate })
    .where(eq(orderDeliveries.orderId, orderId))

describe('listDeliveryDays', () => {
  test('counts review, ready and out per day, ascending, overdue included', async () => {
    const fx = await setup()
    const [a, b, c] = fx.orderIds
    await ready(fx, a)
    await ready(fx, b)
    await assign(fx, fx.luis.id, [b])
    await onDay(c, '2026-01-05')
    expect(await daysOf(fx)).toEqual({
      today: businessDate(),
      days: [
        { date: '2026-01-05', review: 1, ready: 0, out: 0 },
        { date: fx.date, review: 0, ready: 1, out: 1 },
      ],
    })
  })

  test('leaves out days without an open order', async () => {
    const fx = await setup()
    const [a, b, c] = fx.orderIds
    await onDay(c, '2026-01-05')
    await cancelOrder(fx.staffA, c)
    expect((await daysOf(fx)).days).toEqual([
      { date: fx.date, review: 2, ready: 0, out: 0 },
    ])
    await cancelOrder(fx.staffA, a)
    await cancelOrder(fx.staffA, b)
    expect((await daysOf(fx)).days).toEqual([])
  })

  test('needs access to the warehouse and delivery enabled', async () => {
    const fx = await setup()
    expect(
      (await errorOf(listDeliveryDays(fx.managerB, { warehouseId: fx.a.id })))
        .code,
    ).toBe('forbidden')
    expect(
      (await errorOf(listDeliveryDays(fx.staffA, { warehouseId: 'x' }))).code,
    ).toBe('not_found')
    await setDeliveryEnabled(fx.owner, false)
    const listError = await errorOf(
      listDeliveryOrders(fx.staffA, { warehouseId: fx.a.id, date: fx.date }),
    )
    expect((await errorOf(daysOf(fx))).message).toBe(listError.message)
  })
})

describe('delivery order rows', () => {
  test('carry when the order was placed and its distance', async () => {
    const fx = await setup()
    const [a] = fx.orderIds
    const rows = await listDeliveryOrders(fx.staffA, {
      warehouseId: fx.a.id,
      date: fx.date,
    })
    const row = rows.find((r) => r.orderId === a)!
    const [order] = await db.select().from(orders).where(eq(orders.id, a))
    expect(row.createdAt).toEqual(order.createdAt)
    expect(row.distanceKm).toBe((await deliveryOf(a)).distanceKm)
    expect(row.distanceKm).toBeGreaterThan(0)
  })
})

describe('getEntregasOverview opening day', () => {
  test('opens on the latest overdue day with waiting orders only', async () => {
    const fx = await setup()
    const [a, b, c] = fx.orderIds
    await onDay(a, '2026-01-05')
    await onDay(b, '2026-01-07')
    await onDay(c, '2026-01-09')
    await cancelOrder(fx.staffA, c)
    const overview = await getEntregasOverview(fx.staffA, {
      warehouseId: fx.a.id,
    })
    expect(overview.defaultDate).toBe('2026-01-07')
  })
})
