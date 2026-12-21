import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import { cashMovements } from '#/modules/cash/db/schema'
import { closeCashSession } from '#/modules/cash/services/cash-sessions'
import {
  deliveryPlanRuns,
  deliveryPlanStops,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import {
  assignOrdersToRider,
  unassignOrder,
} from '#/modules/deliveries/services/delivery-assignment'
import { listDeliveryOrders } from '#/modules/deliveries/services/delivery-orders'
import { setDeliveryReady } from '#/modules/deliveries/services/delivery-ready'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import {
  markStopDelivered,
  settleRiderDeliveries,
} from '#/modules/deliveries/services/stop-marks'
import { orders } from '#/modules/orders/db/schema'
import { editReservedOrder } from '#/modules/orders/services/order-edit'
import { getOrder } from '#/modules/orders/services/order-reads'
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

describe('editing a delivery order before it leaves', () => {
  test('lowering or removing a line releases stock, keeps the fee and clears Listo', async () => {
    const fx = await setup()
    const [id] = fx.orderIds
    await ready(fx, id)
    const before = await getOrder(fx.staffA, id)
    expect(before.deliveryFeeCents).toBe(2500)
    const box = before.lines.find((l) => l.presentationId === fx.boxId)!
    const after = await editReservedOrder(fx.staffA, {
      orderId: id,
      changes: [{ presentationId: fx.boxId, quantity: 0 }],
      add: [],
    })
    expect(after.lines).toHaveLength(1)
    expect(after.totalCents).toBe(before.totalCents - box.lineTotalCents)
    expect(
      after.lines.reduce((sum, l) => sum + l.lineTotalCents, 0) + 2500,
    ).toBe(after.totalCents)
    expect((await deliveryOf(id)).readyAt).toBeNull()
  })

  test('cannot raise, add products or empty the order, nor edit once with a rider', async () => {
    const fx = await setup()
    const [id] = fx.orderIds
    expect(
      (
        await errorOf(
          editReservedOrder(fx.staffA, {
            orderId: id,
            changes: [{ presentationId: fx.pieceId, quantity: 5 }],
            add: [],
          }),
        )
      ).message,
    ).toContain('bajar o quitar')
    expect(
      (
        await errorOf(
          editReservedOrder(fx.staffA, {
            orderId: id,
            changes: [
              { presentationId: fx.pieceId, quantity: 0 },
              { presentationId: fx.boxId, quantity: 0 },
            ],
            add: [],
          }),
        )
      ).message,
    ).toContain('sin productos')
    await ready(fx, id)
    await assign(fx, fx.luis.id, [id])
    expect(
      (
        await errorOf(
          editReservedOrder(fx.staffA, {
            orderId: id,
            changes: [{ presentationId: fx.boxId, quantity: 0 }],
            add: [],
          }),
        )
      ).code,
    ).toBe('conflict')
  })
})

describe('assignOrdersToRider', () => {
  test('needs ready orders; the rider run gets the optimized path and the orders go En camino', async () => {
    const fx = await setup()
    const [a, b] = fx.orderIds
    expect((await errorOf(assign(fx, fx.luis.id, [a]))).message).toContain(
      'listos',
    )
    await ready(fx, a)
    await ready(fx, b)
    const plan = await assign(fx, fx.luis.id, [a, b])
    expect(plan.status).toBe('Confirmado')
    expect(plan.runs).toHaveLength(1)
    expect(plan.runs[0]).toMatchObject({
      riderId: fx.luis.id,
      distanceKm: 10,
      durationMin: 20,
    })
    // The fake provider reverses the order.
    expect(plan.runs[0].stops.map((s) => s.orderId)).toEqual([b, a])
    expect(await deliveryOf(a)).toMatchObject({
      status: 'En camino',
      riderId: fx.luis.id,
    })
    const list = await listDeliveryOrders(fx.staffA, {
      warehouseId: fx.a.id,
      date: fx.date,
    })
    expect(list.find((r) => r.orderId === a)?.stage.label).toBe(
      'Asignado a Luis',
    )
    expect(list.find((r) => r.orderId === fx.orderIds[2])?.stage.label).toBe(
      'Por revisar',
    )
  })

  test('extends the rider run later and unassign recomputes or drops it', async () => {
    const fx = await setup()
    const [a, b] = fx.orderIds
    await ready(fx, a)
    await ready(fx, b)
    await assign(fx, fx.luis.id, [a])
    const plan = await assign(fx, fx.luis.id, [b])
    expect(plan.runs).toHaveLength(1)
    expect(plan.runs[0].stops).toHaveLength(2)
    const back = await unassignOrder(fx.staffA, { orderId: a }, fake)
    expect(back?.runs[0].stops.map((s) => s.orderId)).toEqual([b])
    expect(await deliveryOf(a)).toMatchObject({
      status: 'Pendiente',
      riderId: null,
    })
    expect((await deliveryOf(a)).readyAt).not.toBeNull()
    const empty = await unassignOrder(fx.staffA, { orderId: b }, fake)
    expect(empty?.runs).toHaveLength(0)
    expect(await db.select().from(deliveryPlanRuns)).toHaveLength(0)
  })

  test('closed to changes once the rider marks a stop; inactive and foreign riders refused', async () => {
    const fx = await setup()
    const [a, b] = fx.orderIds
    await ready(fx, a)
    await ready(fx, b)
    const plan = await assign(fx, fx.luis.id, [a])
    await markStopDelivered(
      { kind: 'rider', riderId: fx.luis.id, userId: fx.staffA.userId },
      { stopId: plan.runs[0].stops[0].id, markId: 'm' },
    )
    expect((await errorOf(assign(fx, fx.luis.id, [b]))).message).toContain(
      'inició',
    )
    expect(
      (await errorOf(unassignOrder(fx.staffA, { orderId: a }, fake))).code,
    ).toBe('conflict')
    expect((await errorOf(assign(fx, crypto.randomUUID(), [b]))).code).toBe(
      'not_found',
    )
    // Another rider is still free for the other order.
    expect((await assign(fx, fx.marta.id, [b])).runs).toHaveLength(2)
  })

  test('another warehouse staff cannot assign', async () => {
    const fx = await setup()
    await ready(fx, fx.orderIds[0])
    expect(
      (
        await errorOf(
          assignOrdersToRider(
            fx.managerB,
            {
              warehouseId: fx.a.id,
              date: fx.date,
              riderId: fx.luis.id,
              orderIds: [fx.orderIds[0]],
            },
            fake,
          ),
        )
      ).code,
    ).toBe('forbidden')
  })
})

describe('rider marks and settlement', () => {
  test('a rider mark never posts cash even with the drawer open; settling posts it', async () => {
    const fx = await setup()
    const [a] = fx.orderIds
    await ready(fx, a)
    const plan = await assign(fx, fx.luis.id, [a])
    const stopId = plan.runs[0].stops[0].id
    const result = await markStopDelivered(
      { kind: 'rider', riderId: fx.luis.id, userId: fx.staffA.userId },
      { stopId, markId: 'r1', cashReportedCents: 4000 },
    )
    expect(result).toMatchObject({ status: 'Entregado', settled: false })
    expect(
      (await db.select().from(orders).where(eq(orders.id, a)))[0].status,
    ).toBe('Reservado')
    expect(
      await db.select().from(cashMovements).where(eq(cashMovements.orderId, a)),
    ).toHaveLength(0)
    await closeCashSession(fx.staffA, { warehouseId: fx.a.id, countedCents: 0 })
    expect(
      (
        await errorOf(
          settleRiderDeliveries(fx.staffA, {
            warehouseId: fx.a.id,
            riderId: fx.luis.id,
          }),
        )
      ).message,
    ).toBe('Abre la caja antes de cobrar.')
  })

  test('settleRiderDeliveries posts only that rider', async () => {
    const fx = await setup()
    const [a, b] = fx.orderIds
    await ready(fx, a)
    await ready(fx, b)
    const one = await assign(fx, fx.luis.id, [a])
    const two = await assign(fx, fx.marta.id, [b])
    const actor = (riderId: string) => ({
      kind: 'rider' as const,
      riderId,
      userId: fx.staffA.userId,
    })
    await markStopDelivered(actor(fx.luis.id), {
      stopId: one.runs.find((r) => r.riderId === fx.luis.id)!.stops[0].id,
      markId: 'l',
    })
    await markStopDelivered(actor(fx.marta.id), {
      stopId: two.runs.find((r) => r.riderId === fx.marta.id)!.stops[0].id,
      markId: 'm',
    })
    expect(
      await settleRiderDeliveries(fx.staffA, {
        warehouseId: fx.a.id,
        riderId: fx.luis.id,
      }),
    ).toEqual({ settled: 1, remaining: 0 })
    const open = await db
      .select()
      .from(deliveryPlanStops)
      .where(eq(deliveryPlanStops.status, 'Entregado'))
    expect(open.filter((s) => s.settledAt === null)).toHaveLength(1)
  })
})
