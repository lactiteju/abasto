import { beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { getRidersOverview } from '#/modules/riders/server/riders-overview'
import { assignRider } from '#/modules/riders/services/assignments'
import {
  getAssignment,
  listAssignments,
} from '#/modules/riders/services/assignment-reads'
import { rechargeAssignment } from '#/modules/riders/services/recharge'
import {
  errorOf,
  receive,
  riderState,
  setupRiders,
} from '#/modules/riders/services/testing'
import { createRoute, setRouteActive } from '#/modules/routes/services/routes'

beforeEach(() => resetDatabase(db))

async function setup() {
  const fx = await setupRiders()
  await receive(fx, { productId: fx.milkBox.id, quantity: 300 })
  const route = await createRoute(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Norte',
    defaultRiderId: fx.rider.id,
  })
  const assign = (routeId?: string | null) =>
    assignRider(fx.staffA, {
      riderId: fx.rider.id,
      routeId,
      lines: [{ productId: fx.milkBox.id, boxes: 1, units: 0 }],
    })
  return { fx, route, assign }
}

describe('assignRider · route', () => {
  test('stores the route and shows its name in reads and the overview', async () => {
    const { fx, route, assign } = await setup()
    const detail = await assign(route.id)
    expect(detail).toMatchObject({ routeId: route.id, routeName: 'Norte' })
    expect((await getAssignment(fx.staffA, detail.id)).routeId).toBe(route.id)
    expect(
      (await listAssignments(fx.staffA, { warehouseId: fx.a.id }))[0],
    ).toMatchObject({ routeId: route.id, routeName: 'Norte' })
    const view = await getRidersOverview(fx.managerA, fx.a.id)
    expect(view.routes).toEqual([
      { id: route.id, name: 'Norte', defaultRiderId: fx.rider.id },
    ])
  })

  test('the route is optional', async () => {
    const { assign } = await setup()
    expect(await assign(null)).toMatchObject({
      routeId: null,
      routeName: null,
    })
  })

  test('a recharge keeps the assignment route', async () => {
    const { fx, route, assign } = await setup()
    const detail = await assign(route.id)
    const after = await rechargeAssignment(fx.staffA, {
      assignmentId: detail.id,
      lines: [{ productId: fx.milkBox.id, boxes: 1, units: 0 }],
    })
    expect(after.routeId).toBe(route.id)
  })

  test('rejects archived, foreign-warehouse and malformed routes without side effects', async () => {
    const { fx, route, assign } = await setup()
    const other = await createRoute(fx.owner, {
      warehouseId: fx.b.id,
      name: 'Sur',
    })
    const archived = await createRoute(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Vieja',
    })
    await setRouteActive(fx.owner, { routeId: archived.id, active: false })
    const before = await riderState()
    for (const routeId of [
      other.id,
      archived.id,
      'not-a-uuid',
      '00000000-0000-4000-8000-000000000000',
    ]) {
      expect((await errorOf(() => assign(routeId))).code).toBe('invalid')
    }
    expect(await riderState()).toEqual(before)
    expect((await assign(route.id)).routeId).toBe(route.id)
  })
})
