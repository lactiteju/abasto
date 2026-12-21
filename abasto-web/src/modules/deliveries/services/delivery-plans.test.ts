import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import {
  deliveryPlanRuns,
  deliveryPlanStops,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import {
  markDelivered,
  placeDeliveryOrder,
} from '#/modules/deliveries/services/deliveries'
import {
  confirmPlan,
  getDeliveryPlan,
  moveStop,
  proposePlan,
  reorderRun,
} from '#/modules/deliveries/services/delivery-plans'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import { lots } from '#/modules/inventory/db/schema'
import { orders } from '#/modules/orders/db/schema'
import { cancelOrder } from '#/modules/orders/services/order-actions'
import {
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import { riderAssignments } from '#/modules/riders/db/schema'
import {
  assignRider as assignLoad,
  cancelAssignment,
} from '#/modules/riders/services/assignments'
import { createRider } from '#/modules/riders/services/riders'
import { routes } from '#/modules/routes/db/schema'
import { RoutingError } from '#/modules/routes/services/routing'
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
const calls: string[] = []
/** Reverses the input order so tests can see the provider order is applied. */
const fake: RoutingProvider = {
  optimize: async (_start, points) => {
    calls.push(`optimize:${points.length}`)
    return {
      order: points.map((_, i) => points.length - 1 - i),
      geometry: line,
      distanceKm: 10,
      durationMin: 20,
    }
  },
  follow: async (_start, points) => {
    calls.push(`follow:${points.length}`)
    return { geometry: line, distanceKm: 11, durationMin: 22 }
  },
}
beforeEach(() => {
  calls.length = 0
})

const warehouseAt = { latitude: 19.4326, longitude: -99.1332 }
const north = { latitude: 19.4426, longitude: -99.1332 }
const northB = { latitude: 19.4436, longitude: -99.1332 }
const south = { latitude: 19.4226, longitude: -99.1332 }
const southB = { latitude: 19.4216, longitude: -99.1332 }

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
  const place = (point: { latitude: number; longitude: number }) =>
    placeDeliveryOrder(shopper, {
      warehouseId: fx.a.id,
      lines: [{ presentationId: fx.pieceId, quantity: 1 }],
      delivery: {
        address: 'Calle Hidalgo 34, Centro',
        references: '',
        phone: '5512345678',
        ...point,
      },
    })
  const orderIds = [
    await place(north),
    await place(northB),
    await place(south),
    await place(southB),
  ]
  const date = (
    await db
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, orderIds[0]))
  )[0].deliveryDate
  return { ...fx, shopper, luis, marta, place, orderIds, date }
}
type Fx = Awaited<ReturnType<typeof setup>>

const propose = (fx: Fx, riderIds = [fx.luis.id, fx.marta.id]) =>
  proposePlan(
    fx.staffA,
    { warehouseId: fx.a.id, date: fx.date, riderIds },
    fake,
  )

describe('proposePlan', () => {
  test('splits orders among riders, optimizes each run and stores paths', async () => {
    const fx = await setup()
    const plan = await propose(fx)
    expect(plan.status).toBe('Borrador')
    expect(plan.runs).toHaveLength(2)
    expect(plan.runs.map((run) => run.stops.length)).toEqual([2, 2])
    expect(plan.runs[0].color).not.toBe(plan.runs[1].color)
    for (const run of plan.runs) {
      expect(run.distanceKm).toBe(10)
      expect(run.computedAt).not.toBeNull()
      expect(run.stops.map((stop) => stop.position)).toEqual([0, 1])
    }
    expect(calls.sort()).toEqual(['optimize:2', 'optimize:2'])
    // Each run holds a pair of neighbours (north pair or south pair).
    for (const run of plan.runs) {
      const lats = run.stops.map((stop) => stop.latitude > warehouseAt.latitude)
      expect(new Set(lats).size).toBe(1)
    }
    expect(
      (
        await getDeliveryPlan(fx.staffA, {
          warehouseId: fx.a.id,
          date: fx.date,
        })
      ).unplanned,
    ).toBe(0)
  })

  test('a habitual route sends its nearby stops to its rider', async () => {
    const fx = await setup()
    await db.insert(routes).values({
      warehouseId: fx.a.id,
      name: 'Norte',
      color: '#c81d4e',
      defaultRiderId: fx.luis.id,
      geometry: {
        type: 'LineString',
        coordinates: [
          [-99.1332, 19.4426],
          [-99.1332, 19.5],
        ],
      },
      distanceKm: 8,
      durationMin: 10,
      computedAt: new Date(),
      createdBy: fx.owner.userId,
    })
    const plan = await propose(fx)
    const luis = plan.runs.find((run) => run.riderId === fx.luis.id)!
    expect(luis.color).toBe('#c81d4e')
    expect(luis.stops.every((s) => s.latitude > warehouseAt.latitude)).toBe(
      true,
    )
    expect(luis.stops).toHaveLength(2)
  })

  test('re-proposing replaces the draft; a rider with no orders gets an empty run', async () => {
    const fx = await setup()
    await propose(fx)
    const again = await propose(fx, [fx.luis.id])
    expect(again.runs).toHaveLength(1)
    expect(again.runs[0].stops).toHaveLength(4)
    expect(await db.select().from(deliveryPlanStops)).toHaveLength(4)
  })

  test('rejects invalid input, other warehouses, forbidden actors and provider failures', async () => {
    const fx = await setup()
    const base = { warehouseId: fx.a.id, date: fx.date }
    expect(
      (await errorOf(proposePlan(fx.staffA, { ...base, riderIds: [] }, fake)))
        .code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(
          proposePlan(
            fx.staffA,
            { ...base, date: 'mañana', riderIds: [fx.luis.id] },
            fake,
          ),
        )
      ).code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(
          proposePlan(
            fx.staffA,
            { ...base, date: '2020-01-01', riderIds: [fx.luis.id] },
            fake,
          ),
        )
      ).code,
    ).toBe('conflict')
    expect(
      (
        await errorOf(
          proposePlan(fx.managerB, { ...base, riderIds: [fx.luis.id] }, fake),
        )
      ).code,
    ).toBe('forbidden')
    const broken: RoutingProvider = {
      ...fake,
      optimize: async () => {
        throw new RoutingError('UNAVAILABLE', 'down')
      },
    }
    const failure = await errorOf(
      proposePlan(fx.staffA, { ...base, riderIds: [fx.luis.id] }, broken),
    )
    expect(failure.message).toBe('El servicio de rutas no está disponible.')
    expect(await db.select().from(deliveryPlanRuns)).toHaveLength(0)
  })

  test('cancelled orders are left out', async () => {
    const fx = await setup()
    await cancelOrder(fx.staffA, fx.orderIds[0])
    const plan = await propose(fx, [fx.luis.id])
    const planned = plan.runs.flatMap((run) => run.stops.map((s) => s.orderId))
    expect(planned).toHaveLength(3)
    expect(planned).not.toContain(fx.orderIds[0])
  })
})

describe('moveStop and reorderRun', () => {
  test('moving recomputes both runs; reorder follows the given order', async () => {
    const fx = await setup()
    const plan = await propose(fx)
    calls.length = 0
    const [from, to] = plan.runs
    const stop = from.stops[0]
    const moved = await moveStop(
      fx.staffA,
      { stopId: stop.id, toRunId: to.id },
      fake,
    )
    expect(calls.sort()).toEqual(['optimize:1', 'optimize:3'])
    expect(moved.runs.find((r) => r.id === from.id)!.stops).toHaveLength(1)
    expect(moved.runs.find((r) => r.id === to.id)!.stops).toHaveLength(3)
    const target = moved.runs.find((r) => r.id === to.id)!
    calls.length = 0
    const wanted = [...target.stops].reverse().map((s) => s.id)
    const reordered = await reorderRun(
      fx.staffA,
      { runId: to.id, stopIds: wanted },
      fake,
    )
    expect(calls).toEqual(['follow:3'])
    expect(
      reordered.runs.find((r) => r.id === to.id)!.stops.map((s) => s.id),
    ).toEqual(wanted)
  })

  test('emptying a run clears its path; bad orders and confirmed plans are rejected', async () => {
    const fx = await setup()
    const plan = await propose(fx)
    const [a, b] = plan.runs
    await moveStop(fx.staffA, { stopId: a.stops[0].id, toRunId: b.id }, fake)
    const emptied = await moveStop(
      fx.staffA,
      { stopId: a.stops[1].id, toRunId: b.id },
      fake,
    )
    const run = emptied.runs.find((r) => r.id === a.id)!
    expect(run.stops).toHaveLength(0)
    expect(run.geometry).toBeNull()
    expect(run.distanceKm).toBeNull()
    expect(
      (await errorOf(reorderRun(fx.staffA, { runId: b.id, stopIds: [] }, fake)))
        .code,
    ).toBe('invalid')
    await confirmPlan(fx.staffA, { planId: plan.id })
    expect(
      (
        await errorOf(
          moveStop(fx.staffA, { stopId: b.stops[0].id, toRunId: a.id }, fake),
        )
      ).code,
    ).toBe('conflict')
    expect((await errorOf(propose(fx))).code).toBe('conflict')
  })
})

describe('confirmPlan', () => {
  test('assigns riders and keeps stock held once; delivering moves stock and cash as today', async () => {
    const fx = await setup()
    const plan = await propose(fx)
    const heldBefore = (await db.select().from(lots)).reduce(
      (sum, lot) => sum + lot.reserved,
      0,
    )
    const confirmed = await confirmPlan(fx.staffA, { planId: plan.id })
    expect(confirmed.status).toBe('Confirmado')
    expect(confirmed.runs.every((run) => run.riderAssignmentId === null)).toBe(
      true,
    )
    expect(await db.select().from(riderAssignments)).toHaveLength(0)
    const heldAfter = (await db.select().from(lots)).reduce(
      (sum, lot) => sum + lot.reserved,
      0,
    )
    expect(heldAfter).toBe(heldBefore)
    for (const run of confirmed.runs) {
      for (const stop of run.stops) {
        const delivery = (
          await db
            .select()
            .from(orderDeliveries)
            .where(eq(orderDeliveries.orderId, stop.orderId))
        )[0]
        expect(delivery.riderId).toBe(run.riderId)
        expect(delivery.status).toBe('En camino')
      }
    }
    const stop = confirmed.runs[0].stops[0]
    await markDelivered(fx.staffA, stop.orderId)
    const delivered = (
      await db.select().from(orders).where(eq(orders.id, stop.orderId))
    )[0]
    expect(delivered.status).not.toBe('Reservado')
    const heldDelivered = (await db.select().from(lots)).reduce(
      (sum, lot) => sum + lot.reserved,
      0,
    )
    expect(heldDelivered).toBeLessThan(heldAfter)
  })

  test('an extra free load creates one assignment that holds only the extra stock', async () => {
    const fx = await setup()
    const plan = await propose(fx)
    const before = (await db.select().from(lots)).reduce(
      (sum, lot) => sum + lot.reserved,
      0,
    )
    const run = plan.runs[0]
    const confirmed = await confirmPlan(fx.staffA, {
      planId: plan.id,
      extraLoads: [
        { runId: run.id, lines: [{ productId: fx.milkBox.id, units: 5 }] },
      ],
    })
    const withLoad = confirmed.runs.find((r) => r.id === run.id)!
    expect(withLoad.riderAssignmentId).not.toBeNull()
    expect(await db.select().from(riderAssignments)).toHaveLength(1)
    const after = (await db.select().from(lots)).reduce(
      (sum, lot) => sum + lot.reserved,
      0,
    )
    expect(after - before).toBe(5)
  })

  test('rejects riders already on route and orders cancelled meanwhile, leaving the draft intact', async () => {
    const fx = await setup()
    const plan = await propose(fx)
    await assignLoad(fx.staffA, {
      riderId: fx.luis.id,
      lines: [{ productId: fx.milkBox.id, units: 1 }],
    })
    const busy = await errorOf(confirmPlan(fx.staffA, { planId: plan.id }))
    expect(busy.code).toBe('conflict')
    expect(busy.message).toContain('Luis')
    const [open] = await db.select().from(riderAssignments)
    await cancelAssignment(fx.staffA, { assignmentId: open.id })
    await cancelOrder(fx.staffA, plan.runs[0].stops[0].orderId)
    const stale = await errorOf(confirmPlan(fx.staffA, { planId: plan.id }))
    expect(stale.code).toBe('conflict')
    expect(
      (await db.select().from(orderDeliveries)).every(
        (d) => d.riderId === null,
      ),
    ).toBe(true)
  })

  test('forbidden for another warehouse manager', async () => {
    const fx = await setup()
    const plan = await propose(fx)
    expect(
      (await errorOf(confirmPlan(fx.managerB, { planId: plan.id }))).code,
    ).toBe('forbidden')
  })
})
