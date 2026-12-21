import { beforeEach, describe, expect, test } from 'bun:test'
import {
  riderLocationResultSchema,
  riderMarkStopResultSchema,
  riderMeSchema,
  riderTodaySchema,
} from '@abasto/store-contracts'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import { internalEmail } from '#/modules/access/lib/username'
import { setupOrders, useClock } from '#/modules/orders/services/testing'
import {
  getRiderMe,
  getRiderTodayEndpoint,
  locationPoster,
  stopMarker,
} from '#/modules/riders/server/rider-endpoints'
import { grantRiderAccess } from '#/modules/riders/services/rider-access'
import { createRider } from '#/modules/riders/services/riders'
import { getMe } from '#/modules/store/server/mobile-endpoints'
import { grantStoreAccess } from '#/modules/store/services/store-access'
import { createRateLimiter } from '#/lib/rate-limit'

beforeEach(() => {
  useClock(() => new Date())
  return resetDatabase(db)
})

const url = (path: string) => `http://localhost:3000/api/mobile/v1${path}`

async function setup() {
  const fx = await setupOrders()
  await grantStoreAccess(fx.owner, {
    customerId: fx.customer.id,
    email: 'norte@cliente.test',
    password: 'cliente-123',
  })
  const rider = await createRider(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Luis',
  })
  await grantRiderAccess(fx.owner, {
    riderId: rider.id,
    username: 'luis',
    password: 'repartidor-1',
  })
  const riderAuth = await signIn(internalEmail('luis'), 'repartidor-1')
  const customerAuth = await signIn('norte@cliente.test', 'cliente-123')
  const as = (headers: Headers, path: string, body?: unknown) =>
    new Request(url(path), {
      method: body === undefined ? 'GET' : 'POST',
      headers: new Headers({
        cookie: headers.get('cookie') ?? '',
        'content-type': 'application/json',
      }),
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  return { ...fx, rider, riderAuth, customerAuth, as }
}

describe('rider endpoints', () => {
  test('me and today for the rider; nothing active yet', async () => {
    const fx = await setup()
    const me = riderMeSchema.parse(
      await (await getRiderMe(fx.as(fx.riderAuth, '/rider/me'))).json(),
    )
    expect(me).toMatchObject({ riderId: fx.rider.id, riderName: 'Luis' })
    const today = riderTodaySchema.parse(
      await (
        await getRiderTodayEndpoint(fx.as(fx.riderAuth, '/rider/today'))
      ).json(),
    )
    expect(today).toMatchObject({ route: null, runs: [], active: false })
  })

  test('401 without a session and for a customer; riders are refused by store endpoints', async () => {
    const fx = await setup()
    expect((await getRiderMe(new Request(url('/rider/me')))).status).toBe(401)
    expect((await getRiderMe(fx.as(fx.customerAuth, '/rider/me'))).status).toBe(
      401,
    )
    expect(
      (await getRiderTodayEndpoint(fx.as(fx.customerAuth, '/rider/today')))
        .status,
    ).toBe(401)
    expect((await getMe(fx.as(fx.riderAuth, '/me'))).status).toBe(401)
  })

  test('location without an outing is 409; a malformed batch is 422', async () => {
    const fx = await setup()
    const post = locationPoster(createRateLimiter(100, 60_000))
    const fix = {
      latitude: 19.4,
      longitude: -99.1,
      recordedAt: new Date().toISOString(),
    }
    const none = await post(
      fx.as(fx.riderAuth, '/rider/location', { locations: [fix] }),
    )
    expect(none.status).toBe(409)
    const bad = await post(
      fx.as(fx.riderAuth, '/rider/location', { locations: [] }),
    )
    expect(bad.status).toBe(422)
    expect(riderLocationResultSchema.safeParse({ accepted: 1 }).success).toBe(
      true,
    )
  })

  test('marking a stop with delivery disabled is 409; the limiter answers 429', async () => {
    const fx = await setup()
    const mark = stopMarker(createRateLimiter(1, 60_000))
    const body = { status: 'No entregado', markId: 'a', reason: 'No estaba' }
    const missing = '00000000-0000-4000-8000-000000000000'
    const first = await mark(
      fx.as(fx.riderAuth, `/rider/stops/${missing}/mark`, body),
      missing,
    )
    expect(first.status).toBe(409) // delivery disabled in this fixture
    const second = await mark(
      fx.as(fx.riderAuth, `/rider/stops/${missing}/mark`, body),
      missing,
    )
    expect(second.status).toBe(429)
    expect(riderMarkStopResultSchema.safeParse({}).success).toBe(false)
  })
})
