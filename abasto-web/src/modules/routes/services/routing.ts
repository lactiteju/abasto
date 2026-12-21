import type { Coordinates } from '#/modules/deliveries/lib/geo'

export type RoutingErrorCode =
  | 'NOT_CONFIGURED'
  | 'TIMEOUT'
  | 'NO_ROUTE'
  | 'NO_TRIP'
  | 'INVALID_INPUT'
  | 'REQUEST_FAILED'
  | 'UNAVAILABLE'

export class RoutingError extends Error {
  constructor(
    readonly code: RoutingErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'RoutingError'
  }
}

/** GeoJSON LineString coordinates: [longitude, latitude] pairs. */
export type RouteGeometry = { type: 'LineString'; coordinates: number[][] }

export type RoutePath = {
  geometry: RouteGeometry
  distanceKm: number
  durationMin: number
}

export type OptimizedRoute = RoutePath & {
  /** Indices into the input `points` (start excluded), in visiting order. */
  order: number[]
}

export interface RoutingProvider {
  /** Fastest round trip start → points → start; the system picks the order. */
  optimize: (
    start: Coordinates,
    points: Coordinates[],
  ) => Promise<OptimizedRoute>
  /** Round trip start → points (given order) → start. */
  follow: (
    start: Coordinates,
    orderedPoints: Coordinates[],
  ) => Promise<RoutePath>
}

type OsrmLeg = { geometry: RouteGeometry; distance: number; duration: number }
type OsrmResponse = {
  code?: string
  message?: string
  trips?: OsrmLeg[]
  routes?: OsrmLeg[]
  waypoints?: { waypoint_index?: number }[]
}

const DEFAULT_TIMEOUT_MS = 15_000

const toPath = (leg: OsrmLeg): RoutePath => ({
  geometry: leg.geometry,
  distanceKm: Math.round(leg.distance / 10) / 100,
  durationMin: Math.round((leg.duration / 60) * 10) / 10,
})

const coordsPath = (list: Coordinates[]) =>
  list.map((p) => `${p.longitude},${p.latitude}`).join(';')

export type OsrmOptions = {
  baseUrl?: string
  timeoutMs?: number
  fetch?: typeof fetch
}

export function createOsrmProvider(options: OsrmOptions = {}): RoutingProvider {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function request(
    path: string,
    params: Record<string, string>,
  ): Promise<OsrmResponse> {
    // Server-only: Vite's import.meta.env only exposes VITE_* vars in SSR.
    const baseUrl = options.baseUrl ?? process.env.OSRM_URL
    if (!baseUrl) {
      throw new RoutingError('NOT_CONFIGURED', 'OSRM_URL is not configured')
    }
    const doFetch = options.fetch ?? fetch
    let res: Response
    try {
      res = await doFetch(
        `${baseUrl.replace(/\/+$/, '')}${path}?${new URLSearchParams({ ...params, geometries: 'geojson', overview: 'full' })}`,
        { signal: AbortSignal.timeout(timeoutMs) },
      )
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new RoutingError('TIMEOUT', `OSRM timed out after ${timeoutMs}ms`)
      }
      throw new RoutingError('UNAVAILABLE', 'OSRM is unreachable')
    }
    let body: OsrmResponse
    try {
      body = (await res.json()) as OsrmResponse
    } catch {
      throw new RoutingError('UNAVAILABLE', `OSRM returned HTTP ${res.status}`)
    }
    if (body.code === 'Ok') return body
    const detail = body.message ?? body.code ?? `HTTP ${res.status}`
    switch (body.code) {
      case 'NoRoute':
        throw new RoutingError('NO_ROUTE', `No route found: ${detail}`)
      case 'NoTrips':
        throw new RoutingError('NO_TRIP', `No trip found: ${detail}`)
      case 'InvalidValue':
      case 'NoSegment':
        throw new RoutingError('INVALID_INPUT', `Invalid input: ${detail}`)
      case 'InvalidInput':
      case 'InvalidUrl':
      case 'InvalidQuery':
      case 'TooBig':
        // Our request, not the user's coordinates, was rejected.
        throw new RoutingError('REQUEST_FAILED', `Request rejected: ${detail}`)
      default:
        throw new RoutingError('UNAVAILABLE', `OSRM error: ${detail}`)
    }
  }

  return {
    async optimize(start, points) {
      if (points.length === 0) {
        throw new RoutingError('INVALID_INPUT', 'At least one point is needed')
      }
      const body = await request(
        `/trip/v1/driving/${coordsPath([start, ...points])}`,
        { source: 'first', roundtrip: 'true' },
      )
      const trip = body.trips?.[0]
      const waypoints = body.waypoints
      if (!trip || !waypoints || waypoints.length !== points.length + 1) {
        throw new RoutingError('NO_TRIP', 'OSRM returned no usable trip')
      }
      // waypoint_index[i] = position of input i in the trip (start is 0).
      const order = waypoints
        .slice(1)
        .map((w, i) => ({ input: i, position: w.waypoint_index ?? -1 }))
        .sort((a, b) => a.position - b.position)
        .map((w) => w.input)
      return { ...toPath(trip), order }
    },

    async follow(start, orderedPoints) {
      if (orderedPoints.length === 0) {
        throw new RoutingError('INVALID_INPUT', 'At least one point is needed')
      }
      const body = await request(
        `/route/v1/driving/${coordsPath([start, ...orderedPoints, start])}`,
        {},
      )
      const route = body.routes?.[0]
      if (!route) throw new RoutingError('NO_ROUTE', 'OSRM returned no route')
      return toPath(route)
    },
  }
}
