import { beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { errorOf, setupRiders } from '#/modules/riders/services/testing'
import { routes } from '#/modules/routes/db/schema'
import { ROUTE_COLORS } from '#/modules/routes/lib/route-colors'
import {
  createRouteInput,
  updateRouteInput,
} from '#/modules/routes/lib/route-inputs'
import {
  optimizeRoute,
  recomputeInOrder,
} from '#/modules/routes/services/route-planning'
import {
  archiveRoute,
  createRoute,
  getRoute,
  listRoutes,
  saveRoutePoints,
  updateRoute,
} from '#/modules/routes/services/routes'
import { RoutingError } from '#/modules/routes/services/routing'
import type { RoutingProvider } from '#/modules/routes/services/routing'
import { warehouses } from '#/modules/warehouses/db/schema'

beforeEach(() => resetDatabase(db))

const line = { type: 'LineString' as const, coordinates: [[0, 0]] }
const calls: string[] = []
const fake: RoutingProvider = {
  optimize: async (_start, points) => {
    calls.push('optimize')
    return {
      order: points.map((_, i) => points.length - 1 - i),
      geometry: line,
      distanceKm: 12.5,
      durationMin: 30,
    }
  },
  follow: async () => {
    calls.push('follow')
    return { geometry: line, distanceKm: 20, durationMin: 45 }
  },
}
const pts = [
  { latitude: 19.1, longitude: -99.1, label: ' A ' },
  { latitude: 19.2, longitude: -99.2 },
  { latitude: 19.3, longitude: -99.3, label: 'C' },
]

async function setup() {
  const fx = await setupRiders()
  await db
    .update(warehouses)
    .set({ latitude: 19, longitude: -99 })
    .where(eq(warehouses.id, fx.a.id))
  const route = await createRoute(fx.managerA, {
    warehouseId: fx.a.id,
    name: ' Norte ',
  })
  return { ...fx, route }
}

describe('route CRUD', () => {
  test('creates, renames, lists and archives', async () => {
    const fx = await setup()
    expect(fx.route).toMatchObject({
      name: 'Norte',
      active: true,
      geometry: null,
    })
    await updateRoute(fx.managerA, {
      routeId: fx.route.id,
      name: 'Sur',
      defaultRiderId: fx.rider.id,
    })
    expect(
      (await getRoute(fx.managerA, { routeId: fx.route.id })).defaultRiderId,
    ).toBe(fx.rider.id)
    await archiveRoute(fx.owner, { routeId: fx.route.id })
    expect(await listRoutes(fx.owner, { warehouseId: fx.a.id })).toEqual([])
    expect(
      (
        await listRoutes(fx.owner, {
          warehouseId: fx.a.id,
          includeArchived: true,
        })
      ).map((r) => r.name),
    ).toEqual(['Sur'])
  })

  test('rejects duplicate and blank names, and foreign riders', async () => {
    const fx = await setup()
    expect(
      (
        await errorOf(() =>
          createRoute(fx.owner, { warehouseId: fx.a.id, name: 'norte' }),
        )
      ).code,
    ).toBe('conflict')
    expect(
      (
        await errorOf(() =>
          createRoute(fx.owner, { warehouseId: fx.a.id, name: ' ' }),
        )
      ).code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(() =>
          updateRoute(fx.owner, {
            routeId: fx.route.id,
            defaultRiderId: 'nope',
          }),
        )
      ).code,
    ).toBe('invalid')
  })

  test("a manager cannot touch another warehouse's routes", async () => {
    const fx = await setup()
    expect(
      (await errorOf(() => getRoute(fx.managerB, { routeId: fx.route.id })))
        .code,
    ).toBe('forbidden')
    expect(
      (await errorOf(() => archiveRoute(fx.managerB, { routeId: fx.route.id })))
        .code,
    ).toBe('forbidden')
    expect(
      (await errorOf(() => listRoutes(fx.managerB, { warehouseId: fx.a.id })))
        .code,
    ).toBe('forbidden')
    expect(
      (await errorOf(() => getRoute(fx.owner, { routeId: 'bad' }))).code,
    ).toBe('not_found')
  })
})

describe('route color', () => {
  test('new routes take the next unused palette color', async () => {
    const fx = await setup()
    expect(fx.route.color).toBe(ROUTE_COLORS[0].value)
    const second = await createRoute(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Sur',
    })
    expect(second.color).toBe(ROUTE_COLORS[1].value)
    await updateRoute(fx.owner, {
      routeId: fx.route.id,
      color: ROUTE_COLORS[2].value,
    })
    const third = await createRoute(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Este',
    })
    expect(third.color).toBe(ROUTE_COLORS[0].value)
  })

  test('archived routes free their color', async () => {
    const fx = await setup()
    await archiveRoute(fx.owner, { routeId: fx.route.id })
    const next = await createRoute(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Sur',
    })
    expect(next.color).toBe(ROUTE_COLORS[0].value)
  })

  test('accepts an explicit palette color and keeps it on rename', async () => {
    const fx = await setup()
    const route = await createRoute(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Oeste',
      color: ROUTE_COLORS[5].value,
    })
    expect(route.color).toBe(ROUTE_COLORS[5].value)
    const renamed = await updateRoute(fx.owner, {
      routeId: route.id,
      name: 'Poniente',
    })
    expect(renamed.color).toBe(ROUTE_COLORS[5].value)
  })

  test('rejects colors outside the palette', async () => {
    const fx = await setup()
    expect(
      (
        await errorOf(() =>
          createRoute(fx.owner, {
            warehouseId: fx.a.id,
            name: 'X',
            color: '#123456',
          }),
        )
      ).code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(() =>
          updateRoute(fx.owner, { routeId: fx.route.id, color: 'red' }),
        )
      ).code,
    ).toBe('invalid')
    expect(
      createRouteInput.safeParse({
        warehouseId: 'w',
        name: 'x',
        color: '#123456',
      }).success,
    ).toBe(false)
    expect(
      updateRouteInput.safeParse({ routeId: 'r', color: ROUTE_COLORS[3].value })
        .success,
    ).toBe(true)
  })
})

describe('points and planning', () => {
  test('saving points replaces the list and invalidates the path', async () => {
    const fx = await setup()
    await saveRoutePoints(fx.managerA, { routeId: fx.route.id, points: pts })
    await recomputeInOrder(fx.managerA, { routeId: fx.route.id }, fake)
    const saved = await saveRoutePoints(fx.managerA, {
      routeId: fx.route.id,
      points: pts.slice(0, 2),
    })
    expect(saved.points.map((p) => [p.position, p.label])).toEqual([
      [0, 'A'],
      [1, ''],
    ])
    expect(saved).toMatchObject({
      geometry: null,
      distanceKm: null,
      computedAt: null,
    })
  })

  test('rejects out-of-range points', async () => {
    const fx = await setup()
    const error = await errorOf(() =>
      saveRoutePoints(fx.owner, {
        routeId: fx.route.id,
        points: [{ latitude: 91, longitude: 0 }],
      }),
    )
    expect(error.code).toBe('invalid')
  })

  test('optimize reorders per provider and stores the path', async () => {
    const fx = await setup()
    await saveRoutePoints(fx.managerA, { routeId: fx.route.id, points: pts })
    const done = await optimizeRoute(
      fx.managerA,
      { routeId: fx.route.id },
      fake,
    )
    expect(done.points.map((p) => p.label)).toEqual(['C', '', 'A'])
    expect(done).toMatchObject({
      distanceKm: 12.5,
      durationMin: 30,
      geometry: line,
    })
    expect(done.computedAt).toBeInstanceOf(Date)
    const stored = await getRoute(fx.owner, { routeId: fx.route.id })
    expect(stored.points.map((p) => p.position)).toEqual([0, 1, 2])
  })

  test('recompute keeps the order and uses follow', async () => {
    const fx = await setup()
    await saveRoutePoints(fx.managerA, { routeId: fx.route.id, points: pts })
    const done = await recomputeInOrder(
      fx.managerA,
      { routeId: fx.route.id },
      fake,
    )
    expect(done.points.map((p) => p.label)).toEqual(['A', '', 'C'])
    expect(done).toMatchObject({ distanceKm: 20, durationMin: 45 })
  })

  test('fails clearly without warehouse coordinates or points', async () => {
    const fx = await setup()
    expect(
      (
        await errorOf(() =>
          optimizeRoute(fx.owner, { routeId: fx.route.id }, fake),
        )
      ).message,
    ).toMatch(/punto/)
    await saveRoutePoints(fx.owner, { routeId: fx.route.id, points: pts })
    await db
      .update(warehouses)
      .set({ latitude: null, longitude: null })
      .where(eq(warehouses.id, fx.a.id))
    expect(
      (
        await errorOf(() =>
          optimizeRoute(fx.owner, { routeId: fx.route.id }, fake),
        )
      ).message,
    ).toMatch(/ubicación/)
    expect(
      (
        await errorOf(() =>
          recomputeInOrder(fx.owner, { routeId: fx.route.id }, fake),
        )
      ).message,
    ).toMatch(/ubicación/)
  })

  test('provider errors leave points and path untouched', async () => {
    const fx = await setup()
    await saveRoutePoints(fx.owner, { routeId: fx.route.id, points: pts })
    const failing: RoutingProvider = {
      ...fake,
      optimize: async () => {
        throw new RoutingError('UNAVAILABLE', 'down')
      },
    }
    expect(
      (
        await errorOf(() =>
          optimizeRoute(fx.owner, { routeId: fx.route.id }, failing),
        )
      ).code,
    ).toBe('conflict')
    for (const [code, message] of [
      ['REQUEST_FAILED', /No pudimos calcular la ruta/],
      ['INVALID_INPUT', /coordenadas inválidas/],
    ] as const) {
      const failed: RoutingProvider = {
        ...fake,
        optimize: async () => {
          throw new RoutingError(code, 'x')
        },
      }
      const error = await errorOf(() =>
        optimizeRoute(fx.owner, { routeId: fx.route.id }, failed),
      )
      expect(error.message).toMatch(message)
    }
    const bad: RoutingProvider = {
      ...fake,
      optimize: async () => ({
        order: [0, 0, 1],
        geometry: line,
        distanceKm: 1,
        durationMin: 1,
      }),
    }
    expect(
      (
        await errorOf(() =>
          optimizeRoute(fx.owner, { routeId: fx.route.id }, bad),
        )
      ).code,
    ).toBe('conflict')
    const stored = await getRoute(fx.owner, { routeId: fx.route.id })
    expect(stored.points.map((p) => p.label)).toEqual(['A', '', 'C'])
    expect(stored.geometry).toBeNull()
    expect((await db.select().from(routes)).length).toBe(1)
  })
})
