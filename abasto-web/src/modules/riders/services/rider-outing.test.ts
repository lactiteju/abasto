import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import { internalEmail } from '#/modules/access/lib/username'
import { requireActor } from '#/modules/access/services/access'
import {
  deliveryPlanStops,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import {
  confirmPlan,
  proposePlan,
} from '#/modules/deliveries/services/delivery-plans'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import { orders } from '#/modules/orders/db/schema'
import {
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import {
  riderAssignments,
  riderLocations,
  routePointVisits,
} from '#/modules/riders/db/schema'
import {
  getRiderAccess,
  grantRiderAccess,
  requireRider,
  setRiderAccessPassword,
} from '#/modules/riders/services/rider-access'
import {
  failStopAsRider,
  getRiderToday,
  markStopAsRider,
  recordRiderLocations,
  visitRoutePoint,
} from '#/modules/riders/services/rider-outing'
import {
  getLivePositions,
  listLiveRoutes,
} from '#/modules/riders/services/rider-live'
import { createRider } from '#/modules/riders/services/riders'
import { routePoints, routes } from '#/modules/routes/db/schema'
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
  optimize: async (_s, points) => ({
    order: points.map((_, i) => i),
    geometry: line,
    distanceKm: 10,
    durationMin: 20,
  }),
  follow: async () => ({ geometry: line, distanceKm: 11, durationMin: 22 }),
}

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
  const marta = await createRider(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Marta',
  })
  await grantRiderAccess(fx.owner, {
    riderId: luis.id,
    username: 'luis',
    password: 'repartidor-1',
  })
  await grantRiderAccess(fx.owner, {
    riderId: marta.id,
    username: 'marta',
    password: 'repartidor-2',
  })
  const luisSession = await requireRider(
    await signIn(internalEmail('luis'), 'repartidor-1'),
  )
  const martaSession = await requireRider(
    await signIn(internalEmail('marta'), 'repartidor-2'),
  )
  const orderIds = []
  for (const latitude of [19.4426, 19.4436]) {
    orderIds.push(
      await placeDeliveryOrder(shopper, {
        warehouseId: fx.a.id,
        lines: [{ presentationId: fx.pieceId, quantity: 1 }],
        delivery: {
          address: 'Calle Hidalgo 34',
          references: '',
          phone: '5512345678',
          latitude,
          longitude: -99.1332,
        },
      }),
    )
  }
  const date = (
    await db
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, orderIds[0]))
  )[0].deliveryDate
  const draft = await proposePlan(
    fx.staffA,
    { warehouseId: fx.a.id, date, riderIds: [luis.id] },
    fake,
  )
  const plan = await confirmPlan(fx.staffA, { planId: draft.id })
  return { ...fx, shopper, luis, marta, luisSession, martaSession, plan, date }
}
type Fx = Awaited<ReturnType<typeof setup>>

/** The plan's date is tomorrow: move the clock so it is "today". */
const onPlanDay = (fx: Fx) => useClock(() => new Date(`${fx.date}T15:00:00Z`))

describe('rider accounts', () => {
  test('the rider session reaches rider endpoints and never staff or store ones', async () => {
    const fx = await setup()
    const headers = await signIn(internalEmail('luis'), 'repartidor-1')
    expect((await requireRider(headers)).riderId).toBe(fx.luis.id)
    expect((await errorOf(requireActor(headers))).code).toBe('forbidden')
    expect((await errorOf(requireCustomer(headers))).code).toBe('unauthorized')
  })

  test('customers and staff are not riders', async () => {
    await setup()
    const customer = await signIn('norte@cliente.test', 'cliente-123')
    expect((await errorOf(requireRider(customer))).code).toBe('unauthorized')
  })

  test('one account per rider; manager of another warehouse cannot grant', async () => {
    const fx = await setup()
    expect(
      (
        await errorOf(
          grantRiderAccess(fx.owner, {
            riderId: fx.luis.id,
            username: 'otro',
            password: 'repartidor-9',
          }),
        )
      ).code,
    ).toBe('conflict')
    const extra = await createRider(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Zoe',
    })
    expect(
      (
        await errorOf(
          grantRiderAccess(fx.managerB, {
            riderId: extra.id,
            username: 'zoe',
            password: 'repartidor-9',
          }),
        )
      ).code,
    ).toBe('forbidden')
    await grantRiderAccess(fx.staffA, {
      riderId: extra.id,
      username: 'zoe',
      password: 'repartidor-9',
    })
    expect(await getRiderAccess(fx.staffA, extra.id)).toMatchObject({
      username: 'zoe',
      disabled: false,
    })
  })

  test('resetting the password signs the rider out; inactive riders are refused', async () => {
    const fx = await setup()
    const headers = await signIn(internalEmail('luis'), 'repartidor-1')
    await setRiderAccessPassword(fx.owner, {
      riderId: fx.luis.id,
      password: 'nueva-clave-1',
    })
    expect((await errorOf(requireRider(headers))).code).toBe('unauthorized')
    const again = await signIn(internalEmail('luis'), 'nueva-clave-1')
    await db
      .update(user)
      .set({ disabled: true })
      .where(eq(user.id, fx.luisSession.userId))
    expect((await errorOf(requireRider(again))).code).toBeDefined()
  })
})

describe('getRiderToday and stop marks', () => {
  test("shows only the rider's own run, with stops in order", async () => {
    const fx = await setup()
    onPlanDay(fx)
    const today = await getRiderToday(fx.luisSession)
    expect(today.runs).toHaveLength(1)
    expect(today.runs[0].stops).toHaveLength(2)
    expect(today.runs[0].stops[0]).toMatchObject({
      status: 'Pendiente',
      phone: '5512345678',
    })
    // Each stop lists only its own order's products.
    for (const stop of today.runs[0].stops) {
      expect(stop.lines).toEqual([
        {
          productName: 'Leche entera 1L',
          presentationName: 'Pieza',
          quantity: 1,
        },
      ])
    }
    expect(today.active).toBe(true)
    const other = await getRiderToday(fx.martaSession)
    expect(other.runs).toHaveLength(0)
    expect(other.active).toBe(false)
  })

  test('another rider cannot mark the stop', async () => {
    const fx = await setup()
    const stop = fx.plan.runs[0].stops[0]
    const error = await errorOf(
      markStopAsRider(fx.martaSession, { stopId: stop.id, markId: 'x-1' }),
    )
    expect(error.code).toBe('forbidden')
  })

  test('delivered mark is idempotent, keeps the offline time and never posts cash', async () => {
    const fx = await setup()
    onPlanDay(fx)
    const stop = fx.plan.runs[0].stops[0]
    const earlier = new Date(Date.now() - 3_600_000)
    const first = await markStopAsRider(fx.luisSession, {
      stopId: stop.id,
      markId: 'm-1',
      cashReportedCents: 1500,
      markedAt: earlier,
    })
    expect(first).toMatchObject({
      status: 'Entregado',
      settled: false,
      replayed: false,
    })
    const again = await markStopAsRider(fx.luisSession, {
      stopId: stop.id,
      markId: 'm-1',
    })
    expect(again.replayed).toBe(true)
    const row = (
      await db
        .select()
        .from(deliveryPlanStops)
        .where(eq(deliveryPlanStops.id, stop.id))
    )[0]
    expect(row.markedAt?.getTime()).toBe(earlier.getTime())
    expect(row.settledAt).toBeNull()
    expect(
      (await db.select().from(orders).where(eq(orders.id, stop.orderId)))[0]
        .status,
    ).toBe('Reservado')
    const other = await errorOf(
      markStopAsRider(fx.luisSession, { stopId: stop.id, markId: 'm-2' }),
    )
    expect(other.code).toBe('conflict')
  })

  test('a future client time is capped at the server time', async () => {
    const fx = await setup()
    const clock = new Date(`${fx.date}T15:00:00Z`)
    useClock(() => clock)
    const stop = fx.plan.runs[0].stops[0]
    const future = new Date(clock.getTime() + 86_400_000)
    await markStopAsRider(fx.luisSession, {
      stopId: stop.id,
      markId: 'm-f',
      markedAt: future,
    })
    const row = (
      await db
        .select()
        .from(deliveryPlanStops)
        .where(eq(deliveryPlanStops.id, stop.id))
    )[0]
    expect(row.markedAt!.getTime()).toBeLessThanOrEqual(clock.getTime())
  })

  test('a failed mark always reschedules the order', async () => {
    const fx = await setup()
    onPlanDay(fx)
    const stop = fx.plan.runs[0].stops[0]
    const result = await failStopAsRider(fx.luisSession, {
      stopId: stop.id,
      markId: 'f-1',
      reason: 'No estaba',
    })
    expect(result).toMatchObject({
      status: 'No entregado',
      resolution: 'Reprogramado',
    })
    expect(
      (
        await db
          .select()
          .from(orderDeliveries)
          .where(eq(orderDeliveries.orderId, stop.orderId))
      )[0],
    ).toMatchObject({ status: 'Pendiente', riderId: null })
  })
})

describe('locations', () => {
  const fix = (recordedAt: Date) => ({
    latitude: 19.43,
    longitude: -99.13,
    accuracy: 8,
    recordedAt,
  })

  test('rejected without an active outing, accepted with one', async () => {
    const fx = await setup()
    onPlanDay(fx)
    expect(
      (await errorOf(recordRiderLocations(fx.martaSession, [fix(new Date())])))
        .code,
    ).toBe('conflict')
    expect(
      await recordRiderLocations(fx.luisSession, [
        fix(new Date()),
        fix(new Date(Date.now() + 86_400_000)),
      ]),
    ).toEqual({ accepted: 2 })
  })

  test('caps the batch, drops fixes older than 7 days and clears old rows', async () => {
    const fx = await setup()
    onPlanDay(fx)
    const many = Array.from({ length: 101 }, () => fix(new Date()))
    expect(
      (await errorOf(recordRiderLocations(fx.luisSession, many))).code,
    ).toBe('invalid')
    const old = new Date(Date.now() - 8 * 86_400_000)
    await db.insert(riderLocations).values({
      riderId: fx.luis.id,
      latitude: 1,
      longitude: 1,
      recordedAt: old,
    })
    const result = await recordRiderLocations(fx.luisSession, [
      fix(old),
      fix(new Date()),
    ])
    expect(result.accepted).toBe(1)
    expect(await db.select().from(riderLocations)).toHaveLength(1)
  })

  test('keeps accepting for 30 minutes after the last mark, then stops', async () => {
    const fx = await setup()
    onPlanDay(fx)
    for (const stop of fx.plan.runs[0].stops) {
      await markStopAsRider(fx.luisSession, {
        stopId: stop.id,
        markId: `m-${stop.id}`,
      })
    }
    expect(
      await recordRiderLocations(fx.luisSession, [fix(new Date())]),
    ).toEqual({ accepted: 1 })
    useClock(() => new Date(`${fx.date}T15:20:00Z`))
    expect(
      await recordRiderLocations(fx.luisSession, [fix(new Date())]),
    ).toEqual({ accepted: 1 })
    useClock(() => new Date(`${fx.date}T15:31:00Z`))
    expect(
      (await errorOf(recordRiderLocations(fx.luisSession, [fix(new Date())])))
        .code,
    ).toBe('conflict')
  })
})

describe('live tracking (web)', () => {
  test('gives the latest fix with a heading, only for the warehouse riders', async () => {
    const fx = await setup()
    onPlanDay(fx)
    const stamp = new Date(`${fx.date}T14:58:00Z`)
    const later = new Date(`${fx.date}T14:59:00Z`)
    await db.insert(riderLocations).values([
      {
        riderId: fx.luis.id,
        latitude: 19.4,
        longitude: -99.13,
        recordedAt: stamp,
      },
      {
        riderId: fx.luis.id,
        latitude: 19.41,
        longitude: -99.13,
        recordedAt: later,
      },
    ])
    const live = await getLivePositions(fx.staffA, {
      warehouseId: fx.a.id,
      riderIds: [fx.luis.id, fx.marta.id],
    })
    expect(live).toHaveLength(1)
    expect(live[0]).toMatchObject({
      riderId: fx.luis.id,
      latitude: 19.41,
      heading: 0,
    })
    expect(
      await getLivePositions(fx.staffA, {
        warehouseId: fx.a.id,
        riderIds: ['not-a-uuid'],
      }),
    ).toEqual([])
  })

  test('another warehouse staff cannot read them; no open assignment means no routes', async () => {
    const fx = await setup()
    expect(
      (
        await errorOf(
          getLivePositions(fx.managerB, {
            warehouseId: fx.a.id,
            riderIds: [fx.luis.id],
          }),
        )
      ).code,
    ).toBe('forbidden')
    expect(await listLiveRoutes(fx.staffA, { warehouseId: fx.a.id })).toEqual(
      [],
    )
  })
})

describe('route points (model A)', () => {
  async function withRoute(fx: Fx) {
    const [route] = await db
      .insert(routes)
      .values({
        warehouseId: fx.a.id,
        name: 'Centro',
        createdBy: fx.owner.userId,
      })
      .returning()
    const points = await db
      .insert(routePoints)
      .values([
        {
          routeId: route.id,
          position: 0,
          latitude: 19.43,
          longitude: -99.13,
          label: 'Tienda 1',
        },
        {
          routeId: route.id,
          position: 1,
          latitude: 19.44,
          longitude: -99.14,
          label: 'Tienda 2',
        },
      ])
      .returning()
    await db.insert(riderAssignments).values({
      warehouseId: fx.a.id,
      riderId: fx.marta.id,
      status: 'En ruta',
      createdBy: fx.owner.userId,
      routeId: route.id,
    })
    return points
  }

  test('today returns the open assignment with its route and visits', async () => {
    const fx = await setup()
    const points = await withRoute(fx)
    const visit = await visitRoutePoint(fx.martaSession, {
      pointId: points[0].id,
      markId: 'v-1',
    })
    expect(visit.replayed).toBe(false)
    const today = await getRiderToday(fx.martaSession)
    expect(today.active).toBe(true)
    expect(today.route?.route?.name).toBe('Centro')
    expect(today.route?.route?.points.map((p) => p.visited)).toEqual([
      true,
      false,
    ])
  })

  test('a visit is idempotent, own-route only and needs an outing', async () => {
    const fx = await setup()
    const points = await withRoute(fx)
    await visitRoutePoint(fx.martaSession, {
      pointId: points[1].id,
      markId: 'v-2',
    })
    const again = await visitRoutePoint(fx.martaSession, {
      pointId: points[1].id,
      markId: 'v-2',
    })
    expect(again.replayed).toBe(true)
    expect(await db.select().from(routePointVisits)).toHaveLength(1)
    expect(
      (
        await errorOf(
          visitRoutePoint(fx.luisSession, {
            pointId: points[0].id,
            markId: 'v-3',
          }),
        )
      ).code,
    ).toBe('conflict')
  })
})
