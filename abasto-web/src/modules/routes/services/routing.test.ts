import { describe, expect, test } from 'bun:test'
import { RoutingError, createOsrmProvider } from './routing'

const start = { latitude: 19.4, longitude: -99.1 }
const pts = [
  { latitude: 19.5, longitude: -99.2 },
  { latitude: 19.6, longitude: -99.3 },
  { latitude: 19.7, longitude: -99.4 },
]
const geometry = { type: 'LineString' as const, coordinates: [[-99.1, 19.4]] }

function provider(body: unknown, calls: string[] = []) {
  return createOsrmProvider({
    baseUrl: 'http://osrm.test/',
    fetch: (async (url: string) => {
      calls.push(url)
      return new Response(JSON.stringify(body), { status: 200 })
    }) as unknown as typeof fetch,
  })
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise
  } catch (error) {
    return error instanceof RoutingError ? error.code : 'OTHER'
  }
  return 'NONE'
}

describe('optimize', () => {
  test('returns order as input indices, start excluded', async () => {
    const calls: string[] = []
    const result = await provider(
      {
        code: 'Ok',
        trips: [{ geometry, distance: 12345, duration: 1830 }],
        // start=0; input points 1,2,3 visited as 3,1,2 -> trip positions 2,3,1
        waypoints: [
          { waypoint_index: 0 },
          { waypoint_index: 2 },
          { waypoint_index: 3 },
          { waypoint_index: 1 },
        ],
      },
      calls,
    ).optimize(start, pts)
    expect(result.order).toEqual([2, 0, 1])
    expect(result.distanceKm).toBe(12.35)
    expect(result.durationMin).toBe(30.5)
    expect(result.geometry).toEqual(geometry)
    expect(calls[0]).toBe(
      'http://osrm.test/trip/v1/driving/-99.1,19.4;-99.2,19.5;-99.3,19.6;-99.4,19.7?source=first&roundtrip=true&geometries=geojson&overview=full',
    )
  })

  test('maps OSRM codes to typed errors', async () => {
    const body = (code: string) => ({ code, message: 'x' })
    expect(await codeOf(provider(body('NoTrips')).optimize(start, pts))).toBe(
      'NO_TRIP',
    )
    for (const code of ['InvalidInput', 'InvalidQuery', 'InvalidUrl', 'TooBig'])
      expect(await codeOf(provider(body(code)).optimize(start, pts))).toBe(
        'REQUEST_FAILED',
      )
    for (const code of ['InvalidValue', 'NoSegment'])
      expect(await codeOf(provider(body(code)).optimize(start, pts))).toBe(
        'INVALID_INPUT',
      )
    expect(await codeOf(provider(body('Weird')).optimize(start, pts))).toBe(
      'UNAVAILABLE',
    )
  })

  test('rejects empty points', async () => {
    expect(await codeOf(provider({}).optimize(start, []))).toBe('INVALID_INPUT')
  })
})

describe('follow', () => {
  test('routes in given order and returns to start', async () => {
    const calls: string[] = []
    const result = await provider(
      { code: 'Ok', routes: [{ geometry, distance: 5000, duration: 600 }] },
      calls,
    ).follow(start, pts.slice(0, 1))
    expect(result.distanceKm).toBe(5)
    expect(result.durationMin).toBe(10)
    expect(calls[0]).toBe(
      'http://osrm.test/route/v1/driving/-99.1,19.4;-99.2,19.5;-99.1,19.4?geometries=geojson&overview=full',
    )
  })

  test('NoRoute maps to NO_ROUTE', async () => {
    expect(await codeOf(provider({ code: 'NoRoute' }).follow(start, pts))).toBe(
      'NO_ROUTE',
    )
  })
})

describe('failures', () => {
  test('missing OSRM_URL', async () => {
    const p = createOsrmProvider({ baseUrl: '' })
    expect(await codeOf(p.follow(start, pts))).toBe('NOT_CONFIGURED')
  })

  test('timeout', async () => {
    const p = createOsrmProvider({
      baseUrl: 'http://osrm.test',
      timeoutMs: 10,
      fetch: ((_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason),
          )
        })) as unknown as typeof fetch,
    })
    expect(await codeOf(p.follow(start, pts))).toBe('TIMEOUT')
  })

  test('network failure', async () => {
    const p = createOsrmProvider({
      baseUrl: 'http://osrm.test',
      fetch: (async () => {
        throw new TypeError('fail')
      }) as unknown as typeof fetch,
    })
    expect(await codeOf(p.follow(start, pts))).toBe('UNAVAILABLE')
  })
})
