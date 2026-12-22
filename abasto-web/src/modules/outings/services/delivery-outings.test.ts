import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import type { Actor } from '#/modules/access/lib/policy'
import { signIn } from '#/modules/access/lib/testing'
import { cashMovements } from '#/modules/cash/db/schema'
import {
  closeCashSession,
  openCashSession,
} from '#/modules/cash/services/cash-sessions'
import {
  deliveryPlanStops,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import { assignOrdersToRider } from '#/modules/deliveries/services/delivery-assignment'
import { setDeliveryReady } from '#/modules/deliveries/services/delivery-ready'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import {
  markStopDelivered,
  markStopFailed,
  settleRiderDeliveries,
} from '#/modules/deliveries/services/stop-marks'
import {
  errorOf,
  orderState,
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import { listDeliveryOutings } from '#/modules/outings/services/delivery-outings'
import { createRider } from '#/modules/riders/services/riders'
import type { RoutingProvider } from '#/modules/routes/services/routing'
import {
  grantStoreAccess,
  requireCustomer,
} from '#/modules/store/services/store-access'

beforeEach(() => {
  useClock(() => new Date())
  return resetDatabase(db)
})
afterEach(() => useClock(null))

const line = { type: 'LineString' as const, coordinates: [[-99, 19]] }
const fake: RoutingProvider = {
  optimize: async (_start, points) => ({
    order: points.map((_, i) => i),
    geometry: line,
    distanceKm: 10,
    durationMin: 20,
  }),
  follow: async () => ({ geometry: line, distanceKm: 11, durationMin: 22 }),
}

/** One run of Luis with two stops, on the orders' delivery date. */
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
    latitude: 19.4326,
    longitude: -99.1332,
    rings: [{ maxKm: 8, feeCents: 2500 }],
  })
  await setDeliveryEnabled(fx.owner, true)
  const luis = await createRider(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Luis',
  })
  const orderIds: string[] = []
  for (const latitude of [19.4426, 19.4436]) {
    const id = await placeDeliveryOrder(shopper, {
      warehouseId: fx.a.id,
      lines: [{ presentationId: fx.pieceId, quantity: 1 }],
      delivery: {
        address: 'Calle Hidalgo 34, Centro',
        references: '',
        phone: '5512345678',
        latitude,
        longitude: -99.1332,
      },
    })
    await setDeliveryReady(fx.staffA, { orderId: id, ready: true })
    orderIds.push(id)
  }
  const [{ deliveryDate: date }] = await db
    .select()
    .from(orderDeliveries)
    .where(eq(orderDeliveries.orderId, orderIds[0]))
  const plan = await assignOrdersToRider(
    fx.staffA,
    { warehouseId: fx.a.id, date, riderId: luis.id, orderIds },
    fake,
  )
  const run = plan.runs[0]
  const rider = {
    kind: 'rider' as const,
    riderId: luis.id,
    userId: fx.staffA.userId,
  }
  const [first, second] = run.stops
  return {
    ...fx,
    luis,
    date,
    run,
    // Staff marks post the cash while the drawer is open; riders' never do.
    deliver: (stopId = first.id) =>
      markStopDelivered(
        { kind: 'staff', actor: fx.staffA },
        { stopId, markId: `d-${stopId}` },
      ),
    fail: (stopId = second.id) =>
      markStopFailed(rider, {
        stopId,
        markId: `f-${stopId}`,
        reason: 'No estaba',
        action: 'Reprogramar',
      }),
    stops: [first, second],
  }
}
type Fx = Awaited<ReturnType<typeof setup>>

/** Moves the clock to noon (Mexico) `days` after the plan's date. */
const daysAfter = (fx: Fx, days: number) =>
  useClock(
    () => new Date(Date.parse(`${fx.date}T18:00:00Z`) + days * 86_400_000),
  )
const list = (fx: Fx, actor = fx.staffA) =>
  listDeliveryOutings(actor, { warehouseId: fx.a.id })
const closeDrawer = (fx: Fx) =>
  closeCashSession(fx.staffA, { warehouseId: fx.a.id, countedCents: 0 })

describe('delivery outings', () => {
  test('lists a run of today or later with what list and map need', async () => {
    const fx = await setup()
    const [outing, ...rest] = await list(fx)
    expect(rest).toEqual([])
    expect(outing).toMatchObject({
      id: fx.run.id,
      riderId: fx.luis.id,
      riderName: 'Luis',
      date: fx.date,
      color: fx.run.color,
      geometry: line,
      distanceKm: 10,
      durationMin: 20,
    })
    expect(outing.stops.map((s) => [s.id, s.position, s.status])).toEqual(
      fx.stops.map((s) => [s.id, s.position, 'Pendiente']),
    )
    expect(outing.stops[0]).toMatchObject({
      customerName: 'Distribuidora Norte',
      latitude: 19.4426,
      longitude: -99.1332,
      totalCents: fx.stops[0].totalCents,
      cashReportedCents: null,
      settledAt: null,
      markedAt: null,
      reason: null,
    })
  })

  test('keeps a finished run on its own day', async () => {
    const fx = await setup()
    daysAfter(fx, 0)
    await fx.deliver()
    await fx.fail()
    expect(await list(fx)).toHaveLength(1)
  })

  test('keeps an older run with a pending stop', async () => {
    const fx = await setup()
    daysAfter(fx, 3)
    await fx.deliver()
    expect(await list(fx)).toHaveLength(1)
  })

  test('keeps an older run with unsettled money, until settled', async () => {
    const fx = await setup()
    await closeDrawer(fx)
    await fx.deliver()
    await fx.fail()
    daysAfter(fx, 3)
    const [outing] = await list(fx)
    expect(outing.stops[0]).toMatchObject({
      status: 'Entregado',
      settledAt: null,
    })
  })

  test('drops an older run with every stop closed and settled', async () => {
    const fx = await setup()
    await fx.deliver()
    await fx.fail()
    daysAfter(fx, 1)
    expect(await list(fx)).toEqual([])
  })

  test('drops an older unsettled run once it is collected', async () => {
    const fx = await setup()
    await closeDrawer(fx)
    await fx.deliver()
    await fx.fail()
    await openCashSession(fx.staffA, {
      warehouseId: fx.a.id,
      openingCents: 0,
    })
    await settleRiderDeliveries(fx.staffA, {
      warehouseId: fx.a.id,
      riderId: fx.luis.id,
    })
    daysAfter(fx, 1)
    expect(await list(fx)).toEqual([])
  })

  test('still lists open money with home delivery turned off', async () => {
    const fx = await setup()
    await setDeliveryEnabled(fx.owner, false)
    expect(await list(fx)).toHaveLength(1)
  })

  test('refuses a foreign manager and a malformed id', async () => {
    const fx = await setup()
    expect((await errorOf(() => list(fx, fx.managerB))).code).toBe('forbidden')
    expect(
      (
        await errorOf(() =>
          listDeliveryOutings(fx.staffA, { warehouseId: 'x' }),
        )
      ).code,
    ).toBe('not_found')
  })

  test('another warehouse sees none of them', async () => {
    const fx = await setup()
    expect(
      await listDeliveryOutings(fx.owner, { warehouseId: fx.b.id }),
    ).toEqual([])
  })
})

test('money already delivered can be settled with home delivery turned off', async () => {
  const fx = await setup()
  await closeDrawer(fx)
  await fx.deliver()
  await openCashSession(fx.staffA, { warehouseId: fx.a.id, openingCents: 0 })
  await setDeliveryEnabled(fx.owner, false)
  expect(
    await settleRiderDeliveries(fx.staffA, {
      warehouseId: fx.a.id,
      riderId: fx.luis.id,
    }),
  ).toEqual({ settled: 1, remaining: 0 })
})

test('settling with home delivery off refuses cleanly and posts once', async () => {
  const fx = await setup()
  await closeDrawer(fx)
  await fx.deliver()
  await setDeliveryEnabled(fx.owner, false)
  const target = { warehouseId: fx.a.id, riderId: fx.luis.id }
  const state = async () => ({
    ...(await orderState()),
    cash: await db.select().from(cashMovements),
    stops: await db.select().from(deliveryPlanStops),
  })
  const refused = async (
    actor: Actor,
    input: typeof target,
    code: 'conflict' | 'forbidden' | 'not_found',
  ) => {
    const before = await state()
    const error = await errorOf(() => settleRiderDeliveries(actor, input))
    expect(error.code).toBe(code)
    expect(await state()).toEqual(before)
  }
  await refused(fx.staffA, target, 'conflict')
  await openCashSession(fx.staffA, { warehouseId: fx.a.id, openingCents: 0 })
  await refused(fx.managerB, target, 'forbidden')
  for (const role of ['customer', 'rider'] as const) {
    const actor = { userId: 'x', role, assignments: new Map() }
    await refused(actor, target, 'forbidden')
  }
  await refused(fx.staffA, { ...target, riderId: 'x' }, 'not_found')
  await refused(fx.staffA, { ...target, warehouseId: 'x' }, 'not_found')

  await Promise.allSettled([
    settleRiderDeliveries(fx.staffA, target),
    settleRiderDeliveries(fx.owner, target),
  ])
  const after = await state()
  expect(after.cash.map((m) => m.amountCents)).toEqual([3500])
  expect(after.lots.map((lot) => lot.onHand)).toEqual([99])
  expect(await settleRiderDeliveries(fx.staffA, target)).toEqual({
    settled: 0,
    remaining: 0,
  })
  expect(await state()).toEqual(after)
})
