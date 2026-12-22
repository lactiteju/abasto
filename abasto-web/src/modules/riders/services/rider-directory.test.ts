import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import {
  confirmPlan,
  proposePlan,
} from '#/modules/deliveries/services/delivery-plans'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import { businessDate, useClock } from '#/modules/orders/services/clock'
import {
  assignRider,
  settleAssignment,
} from '#/modules/riders/services/assignments'
import {
  getRiderDirectory,
  getRiderFile,
} from '#/modules/riders/services/rider-directory'
import { registerRider } from '#/modules/riders/services/rider-registration'
import { setRiderActive } from '#/modules/riders/services/riders'
import {
  errorOf,
  receive,
  setupRiders,
} from '#/modules/riders/services/testing'
import { createRoute } from '#/modules/routes/services/routes'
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
  optimize: async (_s, points) => ({
    order: points.map((_, i) => i),
    geometry: line,
    distanceKm: 10,
    durationMin: 20,
  }),
  follow: async () => ({ geometry: line, distanceKm: 11, durationMin: 22 }),
}

/** A confirmed run of one pending stop for Marta; returns its delivery date. */
async function confirmRun(fx: Awaited<ReturnType<typeof setupRiders>>) {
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
  await placeDeliveryOrder(shopper, {
    warehouseId: fx.a.id,
    lines: [{ presentationId: fx.pieceId, quantity: 1 }],
    delivery: {
      address: 'Calle Hidalgo 34',
      references: '',
      phone: '5512345678',
      latitude: 19.4426,
      longitude: -99.1332,
    },
  })
  const date = await db.query.orderDeliveries
    .findFirst()
    .then((row) => row!.deliveryDate)
  const draft = await proposePlan(
    fx.staffA,
    { warehouseId: fx.a.id, date, riderIds: [fx.other.id] },
    fake,
  )
  await confirmPlan(fx.staffA, { planId: draft.id })
  return date
}

const sell = async (fx: Awaited<ReturnType<typeof setupRiders>>) => {
  await receive(fx, { productId: fx.milkBox.id, quantity: 100 })
  return assignRider(fx.staffA, {
    riderId: fx.rider.id,
    lines: [{ productId: fx.milkBox.id, boxes: 1 }],
  })
}

describe('rider directory', () => {
  test('lists phone, account, usual route and both kinds of outing', async () => {
    const fx = await setupRiders()
    const pedro = await registerRider(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Pedro',
      phone: '5512345678',
      username: 'pedro',
      password: 'repartidor-1',
    })
    await setRiderActive(fx.owner, { riderId: pedro.id, active: false })
    const route = await createRoute(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Centro',
      defaultRiderId: fx.rider.id,
    })
    await sell(fx)
    const date = await confirmRun(fx)
    // A run dated tomorrow does not count yet.
    let directory = await getRiderDirectory(fx.owner, fx.a.id)
    const marta = () => directory.riders.find((r) => r.id === fx.other.id)!
    if (date > businessDate()) expect(marta().out.delivery).toBe(false)
    useClock(() => new Date(`${date}T15:00:00Z`))
    directory = await getRiderDirectory(fx.owner, fx.a.id)
    expect(directory).toMatchObject({
      selectedId: fx.a.id,
      canManageRiders: true,
      canGrantRiderAccess: true,
    })
    expect(directory.riders).toEqual([
      {
        id: fx.rider.id,
        name: 'Luis',
        phone: null,
        active: true,
        hasAccess: false,
        username: null,
        routes: [{ id: route.id, name: 'Centro' }],
        out: { sale: true, delivery: false },
      },
      {
        id: fx.other.id,
        name: 'Marta',
        phone: null,
        active: true,
        hasAccess: false,
        username: null,
        routes: [],
        out: { sale: false, delivery: true },
      },
      {
        id: pedro.id,
        name: 'Pedro',
        phone: '5512345678',
        active: false,
        hasAccess: true,
        username: 'pedro',
        routes: [],
        out: { sale: false, delivery: false },
      },
    ])
  })

  test('a manager reads only their warehouse; customers nothing', async () => {
    const fx = await setupRiders()
    const own = await getRiderDirectory(fx.managerB, fx.a.id)
    expect(own.selectedId).toBe(fx.b.id)
    expect(own.riders).toEqual([])
    expect(own.canManageRiders).toBe(false)
    expect(await getRiderDirectory(fx.customerActor, fx.a.id)).toMatchObject({
      selectedId: null,
      riders: [],
    })
  })
})

describe('rider file', () => {
  test('merges both kinds of outing, newest first', async () => {
    const fx = await setupRiders()
    await createRoute(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Centro',
      defaultRiderId: fx.rider.id,
    })
    const assigned = await sell(fx)
    await settleAssignment(fx.staffA, {
      assignmentId: assigned.id,
      deliveredCents: 11000,
      lines: [{ lineId: assigned.lines[0].id }],
    })
    const file = await getRiderFile(fx.staffA, fx.rider.id)
    expect(file.rider).toMatchObject({ id: fx.rider.id, name: 'Luis' })
    expect(file.outings).toMatchObject([
      {
        kind: 'sale',
        id: assigned.id,
        status: 'Liquidada',
        routeName: null,
        differenceCents: -1000,
      },
    ])
    const date = await confirmRun(fx)
    await sellFor(fx, fx.other.id)
    const both = await getRiderFile(fx.owner, fx.other.id)
    expect(both.outings.map((o) => [o.kind, o.date])).toEqual(
      [
        ['delivery', date],
        ['sale', both.outings.find((o) => o.kind === 'sale')!.date],
      ].sort((a, b) => b[1].localeCompare(a[1])),
    )
    expect(both.outings.find((o) => o.kind === 'delivery')).toMatchObject({
      summary: {
        delivered: 0,
        failed: 0,
        pending: 1,
        expectedCents: 0,
        reportedCents: 0,
      },
    })
  })

  test('refuses a foreign manager; unknown ids are not found', async () => {
    const fx = await setupRiders()
    expect(
      (await errorOf(() => getRiderFile(fx.managerB, fx.rider.id))).code,
    ).toBe('forbidden')
    for (const id of ['nope', '00000000-0000-4000-8000-000000000000']) {
      const error = await errorOf(() => getRiderFile(fx.owner, id))
      expect([error.code, error.message]).toEqual([
        'not_found',
        'No encontramos a ese repartidor.',
      ])
    }
  })
})

const sellFor = (
  fx: Awaited<ReturnType<typeof setupRiders>>,
  riderId: string,
) =>
  assignRider(fx.staffA, {
    riderId,
    lines: [{ productId: fx.milkBox.id, boxes: 1 }],
  })
