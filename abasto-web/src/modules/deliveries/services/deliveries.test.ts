import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import { cashMovements } from '#/modules/cash/db/schema'
import {
  closeCashSession,
  getOpenCashSession,
} from '#/modules/cash/services/cash-sessions'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import {
  assignRider,
  cancelDelivery,
  getCounterDeliveries,
  listWarehouseDeliveries,
  markDelivered,
  markOnTheWay,
  measureDelivery,
  placeDeliveryOrder,
} from '#/modules/deliveries/services/deliveries'
import {
  deliveryOffMessage,
  getDeliveryAdmin,
  readDeliveryEnabled,
  setDeliveryCutoff,
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import { getOverview } from '#/modules/overview/services/overview'
import { getCashCuts } from '#/modules/reports/services/cash-cuts'
import { getSalesReport } from '#/modules/reports/services/sales-report'
import { lots } from '#/modules/inventory/db/schema'
import { orders } from '#/modules/orders/db/schema'
import {
  cancelOrder,
  pickupOrder,
} from '#/modules/orders/services/order-actions'
import { editReservedOrder } from '#/modules/orders/services/order-edit'
import { getOrder, listOrders } from '#/modules/orders/services/order-reads'
import { reopenSale } from '#/modules/orders/services/reopen-sale'
import { createOrder } from '#/modules/orders/services/orders'
import {
  advance,
  orderState,
  payCash,
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import { createRider, setRiderActive } from '#/modules/riders/services/riders'
import {
  grantStoreAccess,
  requireCustomer,
} from '#/modules/store/services/store-access'
import {
  cancelMyOrder,
  listMyOrders,
} from '#/modules/store/services/storefront'

/** The error a call rejects with; fails when it resolves. */
const errorOf = (
  call: Promise<unknown> | (() => Promise<unknown>),
): Promise<Error & { code: string }> =>
  (typeof call === 'function' ? call() : call).then(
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

const warehouseAt = { latitude: 19.4326, longitude: -99.1332 }
/** ~1.1 km north, ~5.6 km north and ~30 km north of the warehouse. */
const near = { latitude: 19.4426, longitude: -99.1332 }
const mid = { latitude: 19.4826, longitude: -99.1332 }
const far = { latitude: 19.7026, longitude: -99.1332 }

async function setup(options: { enabled?: boolean } = {}) {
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
    rings: [
      { maxKm: 2, feeCents: 2500 },
      { maxKm: 8, feeCents: 6000 },
    ],
  })
  if (options.enabled !== false) await setDeliveryEnabled(fx.owner, true)
  const rider = await createRider(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Carlos',
  })
  const place = (
    quantity: number,
    point = near,
    extra: { cashTenderedCents?: number } = {},
  ) =>
    placeDeliveryOrder(shopper, {
      warehouseId: fx.a.id,
      lines: [{ presentationId: fx.pieceId, quantity }],
      delivery: {
        address: 'Calle Hidalgo 34, Centro',
        references: 'Cortina lateral',
        phone: '5512345678',
        ...point,
        ...extra,
      },
    })
  return { ...fx, shopper, rider, place }
}

const deliveryOf = async (orderId: string) =>
  (
    await db
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, orderId))
  )[0]
const orderOf = async (orderId: string) =>
  (await db.select().from(orders).where(eq(orders.id, orderId)))[0]

describe('flag off', () => {
  test('is off by default and every delivery path refuses', async () => {
    const fx = await setup({ enabled: false })
    expect(await readDeliveryEnabled()).toBe(false)
    const before = await orderState()
    expect((await errorOf(fx.place(2))).message).toBe(deliveryOffMessage)
    expect((await errorOf(measureDelivery(db, fx.a.id, near))).message).toBe(
      deliveryOffMessage,
    )
    const pickup = await createOrder(fx.staffA, {
      warehouseId: fx.a.id,
      customerId: fx.customer.id,
      lines: [{ presentationId: fx.pieceId, quantity: 1 }],
    })
    for (const call of [
      () =>
        assignRider(fx.staffA, { orderId: pickup.id, riderId: fx.rider.id }),
      () => markOnTheWay(fx.staffA, pickup.id),
      () => markDelivered(fx.staffA, pickup.id),
      () => cancelDelivery(fx.staffA, pickup.id),
      () => listWarehouseDeliveries(fx.staffA, fx.a.id),
    ]) {
      expect((await errorOf(call)).message).toBe(deliveryOffMessage)
    }
    expect(await getCounterDeliveries(fx.staffA, fx.a.id)).toBeNull()
    expect((await orderState()).orders.length).toBe(before.orders.length + 1)
  })

  test('only the owner flips the flag and edits the rings', async () => {
    const fx = await setup({ enabled: false })
    expect((await errorOf(setDeliveryEnabled(fx.staffA, true))).code).toBe(
      'forbidden',
    )
    expect(
      (
        await errorOf(
          setWarehouseDelivery(fx.managerB, {
            warehouseId: fx.b.id,
            latitude: null,
            longitude: null,
            rings: [],
          }),
        )
      ).code,
    ).toBe('forbidden')
    const admin = await getDeliveryAdmin(fx.owner)
    expect(admin.enabled).toBe(false)
    expect(admin.warehouses.find(({ id }) => id === fx.a.id)?.rings).toEqual([
      { maxKm: 2, feeCents: 2500 },
      { maxKm: 8, feeCents: 6000 },
    ])
  })
})

describe('settings validation', () => {
  test('coordinates come in pairs and rings must be sane', async () => {
    const fx = await setup()
    const save = (input: {
      latitude: number | null
      longitude: number | null
      rings: Array<{ maxKm: number; feeCents: number }>
    }) => setWarehouseDelivery(fx.owner, { warehouseId: fx.a.id, ...input })
    expect(
      (await errorOf(save({ latitude: 19, longitude: null, rings: [] }))).code,
    ).toBe('invalid')
    expect(
      (await errorOf(save({ latitude: 91, longitude: 0, rings: [] }))).code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(
          save({ ...warehouseAt, rings: [{ maxKm: 0, feeCents: 100 }] }),
        )
      ).code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(
          save({ ...warehouseAt, rings: [{ maxKm: 2, feeCents: -1 }] }),
        )
      ).code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(
          save({
            ...warehouseAt,
            rings: [
              { maxKm: 2, feeCents: 1 },
              { maxKm: 2, feeCents: 2 },
            ],
          }),
        )
      ).code,
    ).toBe('invalid')
  })
})

describe('quote', () => {
  test('smallest ring that reaches the point sets the fee', async () => {
    const fx = await setup()
    expect(await measureDelivery(db, fx.a.id, near)).toMatchObject({
      feeCents: 2500,
      maxKm: 8,
    })
    expect(await measureDelivery(db, fx.a.id, mid)).toMatchObject({
      feeCents: 6000,
    })
    const out = await measureDelivery(db, fx.a.id, far)
    expect(out.feeCents).toBeNull()
    expect(out.distanceKm).toBeGreaterThan(8)
  })

  test('a warehouse without coordinates or rings does not deliver', async () => {
    const fx = await setup()
    expect((await errorOf(measureDelivery(db, fx.b.id, near))).message).toBe(
      'Este almacén aún no ofrece reparto a domicilio.',
    )
  })
})

describe('placing a delivery order', () => {
  test('adds the fee to the total, stores the delivery and holds the stock', async () => {
    const fx = await setup()
    const orderId = await fx.place(3, near, { cashTenderedCents: 10_000 })
    const order = await orderOf(orderId)
    expect(order).toMatchObject({
      fulfillment: 'delivery',
      status: 'Reservado',
      totalCents: 3000 + 2500,
      source: 'store',
    })
    expect(await deliveryOf(orderId)).toMatchObject({
      status: 'Pendiente',
      feeCents: 2500,
      cashTenderedCents: 10_000,
      riderId: null,
      address: 'Calle Hidalgo 34, Centro',
    })
    const [lot] = await db.select().from(lots)
    expect(lot.reserved).toBe(3)
    const mine = await listMyOrders(fx.shopper)
    expect(mine[0]).toMatchObject({
      fulfillment: 'delivery',
      totalCents: 5500,
      delivery: { status: 'Pendiente', feeCents: 2500, riderName: null },
    })
  })

  test('out of range is refused with a clear error and leaves nothing behind', async () => {
    const fx = await setup()
    const before = await orderState()
    const error = await errorOf(fx.place(2, far))
    expect(error.code).toBe('conflict')
    expect(error.message).toContain('el reparto llega hasta 8 km')
    expect(await orderState()).toEqual(before)
  })

  test('cash that does not cover the total rolls everything back', async () => {
    const fx = await setup()
    const before = await orderState()
    const error = await errorOf(fx.place(3, near, { cashTenderedCents: 5000 }))
    expect(error.code).toBe('invalid')
    expect(await orderState()).toEqual(before)
  })
})

describe('no expiry while open', () => {
  test('a delivery order outlives the reservation hours; a pickup one does not', async () => {
    const fx = await setup()
    const deliveryId = await fx.place(2)
    const pickup = await createOrder(fx.staffA, {
      warehouseId: fx.a.id,
      customerId: fx.customer.id,
      lines: [{ presentationId: fx.pieceId, quantity: 1 }],
    })
    advance(24 * 10)
    const list = await listOrders(fx.staffA, { warehouseId: fx.a.id })
    expect(list.find((o) => o.id === deliveryId)?.status).toBe('Reservado')
    expect(list.find((o) => o.id === pickup.id)?.status).toBe('Vencido')
    const mine = await listMyOrders(fx.shopper)
    expect(mine.find((o) => o.id === deliveryId)?.status).toBe('Reservado')
    const [lot] = await db.select().from(lots)
    expect(lot.reserved).toBe(2)
  })
})

describe('lifecycle', () => {
  test('assign, En camino, Entregado charges cash like a pickup', async () => {
    const fx = await setup()
    const orderId = await fx.place(3, near, { cashTenderedCents: 10_000 })

    expect((await errorOf(markOnTheWay(fx.staffA, orderId))).message).toContain(
      'Asigna un repartidor',
    )
    expect(
      (await errorOf(markDelivered(fx.staffA, orderId))).message,
    ).toContain('En camino antes')

    await assignRider(fx.staffA, { orderId, riderId: fx.rider.id })
    expect(await deliveryOf(orderId)).toMatchObject({ riderId: fx.rider.id })
    await markOnTheWay(fx.staffA, orderId)
    expect(await deliveryOf(orderId)).toMatchObject({ status: 'En camino' })
    const onTheWay = await listMyOrders(fx.shopper)
    expect(onTheWay[0].delivery).toMatchObject({
      status: 'En camino',
      riderName: 'Carlos',
    })

    const result = await markDelivered(fx.staffA, orderId)
    expect(result.status).toBe('Recogido')
    expect(result.payment).toEqual({
      terms: 'contado',
      tenderedCents: 10_000,
      changeCents: 4500,
    })
    expect(await deliveryOf(orderId)).toMatchObject({ status: 'Entregado' })
    const [sale] = await db.select().from(cashMovements)
    expect(sale).toMatchObject({
      type: 'sale',
      amountCents: 5500,
      tenderedCents: 10_000,
      changeCents: 4500,
      orderId,
    })
    const [lot] = await db.select().from(lots)
    expect([lot.onHand, lot.reserved]).toEqual([97, 0])
    const mine = await listMyOrders(fx.shopper)
    expect(mine[0]).toMatchObject({
      status: 'Recogido',
      pickedUpAt: expect.any(Date),
      delivery: { status: 'Entregado' },
    })
    expect((await errorOf(markDelivered(fx.staffA, orderId))).code).toBe(
      'conflict',
    )
  })

  test('without a declared amount the exact total is charged', async () => {
    const fx = await setup()
    const orderId = await fx.place(2)
    await assignRider(fx.staffA, { orderId, riderId: fx.rider.id })
    await markOnTheWay(fx.staffA, orderId)
    const result = await markDelivered(fx.staffA, orderId)
    expect(result.payment).toMatchObject({
      tenderedCents: 4500,
      changeCents: 0,
    })
  })

  test('a closed drawer refuses Entregado and rolls back', async () => {
    const fx = await setup()
    const orderId = await fx.place(2)
    await assignRider(fx.staffA, { orderId, riderId: fx.rider.id })
    await markOnTheWay(fx.staffA, orderId)
    const session = (await getOpenCashSession(fx.staffA, fx.a.id))!
    await closeCashSession(fx.staffA, {
      warehouseId: fx.a.id,
      countedCents: session.expectedCents,
    })
    const error = await errorOf(markDelivered(fx.staffA, orderId))
    expect(error.message).toBe('Abre la caja antes de cobrar.')
    expect(await deliveryOf(orderId)).toMatchObject({ status: 'En camino' })
    expect((await orderOf(orderId)).status).toBe('Reservado')
    expect((await db.select().from(cashMovements)).length).toBe(0)
  })

  test('rider must be an active rider of the same warehouse', async () => {
    const fx = await setup()
    const orderId = await fx.place(1)
    const otherWarehouse = await createRider(fx.owner, {
      warehouseId: fx.b.id,
      name: 'Luis',
    })
    expect(
      (
        await errorOf(
          assignRider(fx.staffA, { orderId, riderId: otherWarehouse.id }),
        )
      ).code,
    ).toBe('not_found')
    await setRiderActive(fx.owner, { riderId: fx.rider.id, active: false })
    expect(
      (await errorOf(assignRider(fx.staffA, { orderId, riderId: fx.rider.id })))
        .message,
    ).toBe('Ese repartidor está inactivo.')
  })

  test('staff of another warehouse cannot operate the delivery', async () => {
    const fx = await setup()
    const orderId = await fx.place(1)
    for (const call of [
      () => assignRider(fx.managerB, { orderId, riderId: fx.rider.id }),
      () => markOnTheWay(fx.managerB, orderId),
      () => markDelivered(fx.managerB, orderId),
      () => cancelDelivery(fx.managerB, orderId),
      () => listWarehouseDeliveries(fx.managerB, fx.a.id),
    ]) {
      expect((await errorOf(call)).code).toBe('forbidden')
    }
  })

  test('the counter panel lists open deliveries with riders', async () => {
    const fx = await setup()
    const orderId = await fx.place(1)
    const panel = await getCounterDeliveries(fx.staffA, fx.a.id)
    expect(panel?.deliveries.map((d) => d.orderId)).toEqual([orderId])
    expect(panel?.riders.map((r) => r.name)).toEqual(['Carlos'])
    await assignRider(fx.staffA, { orderId, riderId: fx.rider.id })
    await markOnTheWay(fx.staffA, orderId)
    await markDelivered(fx.staffA, orderId)
    expect(
      (await getCounterDeliveries(fx.staffA, fx.a.id))?.deliveries,
    ).toEqual([])
  })
})

describe('delivery date and cutoff', () => {
  // Mexico City is UTC-6: 18:00Z = 12:00 local, 03:00Z = 21:00 local the day before.
  test('an order before the cutoff is stored for tomorrow, after it for the day after', async () => {
    const fx = await setup()
    useClock(() => new Date('2026-12-21T18:00:00Z'))
    const early = await fx.place(1)
    expect((await deliveryOf(early)).deliveryDate).toBe('2026-12-22')
    useClock(() => new Date('2026-12-22T03:00:00Z'))
    const late = await fx.place(1)
    expect((await deliveryOf(late)).deliveryDate).toBe('2026-12-23')
  })

  test('the quote carries the date and the cutoff; the owner can move the cutoff', async () => {
    const fx = await setup()
    useClock(() => new Date('2026-12-21T18:00:00Z'))
    expect(await measureDelivery(db, fx.a.id, near)).toMatchObject({
      deliveryDate: '2026-12-22',
      cutoff: '20:00',
    })
    await setDeliveryCutoff(fx.owner, '11:00')
    expect(await measureDelivery(db, fx.a.id, near)).toMatchObject({
      deliveryDate: '2026-12-23',
      cutoff: '11:00',
    })
    expect((await getDeliveryAdmin(fx.owner)).cutoff).toBe('11:00')
    expect((await errorOf(setDeliveryCutoff(fx.owner, '25:00'))).code).toBe(
      'invalid',
    )
    expect((await errorOf(setDeliveryCutoff(fx.staffA, '09:00'))).code).toBe(
      'forbidden',
    )
  })

  test('the customer sees the date and cancels only until the cutoff before delivery', async () => {
    const fx = await setup()
    useClock(() => new Date('2026-12-21T18:00:00Z'))
    const orderId = await fx.place(1)
    const [mine] = await listMyOrders(fx.shopper)
    expect(mine.delivery).toMatchObject({ deliveryDate: '2026-12-22' })
    expect(mine.delivery?.cancelableUntil.toISOString()).toBe(
      '2026-12-22T02:00:00.000Z',
    )
    // 20:00 local on the 21st: the window is closed.
    useClock(() => new Date('2026-12-22T02:00:00Z'))
    const error = await errorOf(cancelMyOrder(fx.shopper, orderId))
    expect(error.message).toContain('hora límite')
    expect((await orderOf(orderId)).status).toBe('Reservado')
    // One minute earlier it still works.
    useClock(() => new Date('2026-12-22T01:59:00Z'))
    expect((await cancelMyOrder(fx.shopper, orderId)).status).toBe('Cancelado')
  })

  test('staff can still cancel after the customer window', async () => {
    const fx = await setup()
    useClock(() => new Date('2026-12-21T18:00:00Z'))
    const orderId = await fx.place(1)
    useClock(() => new Date('2026-12-22T05:00:00Z'))
    await cancelDelivery(fx.staffA, orderId)
    expect((await orderOf(orderId)).status).toBe('Cancelado')
  })
})

describe('cancel and refused shortcuts', () => {
  test('staff cancel releases the stock', async () => {
    const fx = await setup()
    const orderId = await fx.place(4)
    await cancelDelivery(fx.staffA, orderId)
    expect((await orderOf(orderId)).status).toBe('Cancelado')
    const [lot] = await db.select().from(lots)
    expect(lot.reserved).toBe(0)
  })

  test('the customer cancels only while the delivery is Pendiente', async () => {
    const fx = await setup()
    const first = await fx.place(1)
    const cancelled = await cancelMyOrder(fx.shopper, first)
    expect(cancelled.status).toBe('Cancelado')
    const second = await fx.place(1)
    await assignRider(fx.staffA, { orderId: second, riderId: fx.rider.id })
    await markOnTheWay(fx.staffA, second)
    const error = await errorOf(cancelMyOrder(fx.shopper, second))
    expect(error.message).toContain('ya salió a reparto')
    expect((await orderOf(second)).status).toBe('Reservado')
  })

  test('delivery orders cannot be picked up, edited or reopened', async () => {
    const fx = await setup()
    const orderId = await fx.place(2)
    expect(
      (await errorOf(pickupOrder(fx.staffA, orderId, payCash))).message,
    ).toContain('Repartos a domicilio')
    expect(
      (
        await errorOf(
          editReservedOrder(fx.staffA, {
            orderId,
            changes: [{ presentationId: fx.pieceId, quantity: 5 }],
            add: [],
          }),
        )
      ).message,
    ).toContain('bajar o quitar')
    await assignRider(fx.staffA, { orderId, riderId: fx.rider.id })
    await markOnTheWay(fx.staffA, orderId)
    await markDelivered(fx.staffA, orderId)
    expect((await errorOf(reopenSale(fx.owner, orderId))).message).toContain(
      'no se puede reabrir',
    )
  })

  test('generic cancel still works after the flag is turned off', async () => {
    const fx = await setup()
    const orderId = await fx.place(2)
    await setDeliveryEnabled(fx.owner, false)
    await cancelOrder(fx.staffA, orderId)
    expect((await orderOf(orderId)).status).toBe('Cancelado')
  })
})

describe('reports and overview', () => {
  test('a delivered order: cash-cut sales equal report revenue, fee included', async () => {
    const fx = await setup()
    const orderId = await fx.place(3, near, { cashTenderedCents: 10_000 })
    await assignRider(fx.staffA, { orderId, riderId: fx.rider.id })
    await markOnTheWay(fx.staffA, orderId)
    await markDelivered(fx.staffA, orderId)
    const period = { period: { preset: 'today' as const } }
    const cuts = await getCashCuts(fx.owner, {
      ...period,
      warehouseIds: [fx.a.id],
    })
    const report = await getSalesReport(fx.owner, {
      ...period,
      warehouseIds: [fx.a.id],
    })
    expect(cuts.totals.salesCents).toBe(5500)
    expect(report.summary.revenueCents).toBe(cuts.totals.salesCents)
    expect(report.summary.orders).toBe(1)
    expect(report.byDay[0].revenueCents).toBe(5500)
    expect(report.byChannel[0].revenueCents).toBe(5500)
    const fee = report.byProduct.find((row) => row.name === 'Envío a domicilio')
    expect(fee).toMatchObject({ revenueCents: 2500, units: 0, costCents: 0 })
  })

  test('open delivery orders count as open without an expiry check', async () => {
    const fx = await setup()
    await fx.place(1)
    await createOrder(fx.staffA, {
      warehouseId: fx.a.id,
      customerId: fx.customer.id,
      lines: [{ presentationId: fx.pieceId, quantity: 1 }],
    })
    const open = async () =>
      (await getOverview(fx.owner)).warehouses.find(({ id }) => id === fx.a.id)
    expect((await open())?.openOrders).toBe(2)
    advance(24 * 10)
    // The pickup order expired; the delivery one is still open.
    expect((await open())?.openOrders).toBe(1)
    expect((await open())?.expiringTodayOrders).toBe(0)
  })

  test('generic cancel marks the delivery row Cancelado too', async () => {
    const fx = await setup()
    const orderId = await fx.place(2)
    await cancelOrder(fx.staffA, orderId)
    expect(await deliveryOf(orderId)).toMatchObject({ status: 'Cancelado' })
  })

  test('the order detail carries the delivery fee', async () => {
    const fx = await setup()
    const orderId = await fx.place(2)
    expect((await getOrder(fx.staffA, orderId)).deliveryFeeCents).toBe(2500)
  })
})
