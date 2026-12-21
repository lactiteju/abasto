import type { Coordinates } from '#/modules/deliveries/lib/geo'

const EARTH_RADIUS_KM = 6371.0088
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** A stop within this distance of a rider's habitual path counts as on their way. */
export const CORRIDOR_KM = 2

/** Km from `point` to the segment a→b (local flat projection, fine at city/region scale). */
function segmentKm(point: Coordinates, a: Coordinates, b: Coordinates) {
  const cos = Math.cos(radians(point.latitude))
  const project = (p: Coordinates) => ({
    x: radians(p.longitude - point.longitude) * cos * EARTH_RADIUS_KM,
    y: radians(p.latitude - point.latitude) * EARTH_RADIUS_KM,
  })
  const p = project(a)
  const q = project(b)
  const dx = q.x - p.x
  const dy = q.y - p.y
  const lengthSq = dx * dx + dy * dy
  const t =
    lengthSq === 0
      ? 0
      : Math.max(0, Math.min(1, (-p.x * dx + -p.y * dy) / lengthSq))
  return Math.hypot(p.x + t * dx, p.y + t * dy)
}

/** Km from a point to a polyline of `[longitude, latitude]` pairs; Infinity when it has none. */
export function distanceToPathKm(
  point: Coordinates,
  path: ReadonlyArray<ReadonlyArray<number>>,
): number {
  const at = (i: number): Coordinates => ({
    longitude: path[i][0],
    latitude: path[i][1],
  })
  if (path.length === 0) return Infinity
  if (path.length === 1) return segmentKm(point, at(0), at(0))
  let best = Infinity
  for (let i = 1; i < path.length; i++) {
    best = Math.min(best, segmentKm(point, at(i - 1), at(i)))
  }
  return best
}

/** Bearing-like angle (0..2π) of a point around the warehouse, counter-clockwise from east. */
export function angleAround(origin: Coordinates, point: Coordinates): number {
  const dx =
    (point.longitude - origin.longitude) * Math.cos(radians(origin.latitude))
  const dy = point.latitude - origin.latitude
  const angle = Math.atan2(dy, dx)
  return angle < 0 ? angle + 2 * Math.PI : angle
}

export type PlanRider = {
  id: string
  /** Habitual active route path (GeoJSON coordinates), when the rider has one. */
  path?: ReadonlyArray<ReadonlyArray<number>> | null
}
export type PlanStop = { id: string; point: Coordinates }

/**
 * Splits stops among riders. (1) A stop within CORRIDOR_KM of a rider's
 * habitual path goes to the rider whose path is nearest. (2) The rest are swept
 * by angle around the warehouse and cut into contiguous slices (sizes differ by
 * at most one) among the riders without a habitual path; when every rider has a
 * path, leftovers go to the nearest path. Returns rider id → stop ids.
 */
export function assignStops(
  warehouse: Coordinates,
  riders: ReadonlyArray<PlanRider>,
  stops: ReadonlyArray<PlanStop>,
  corridorKm = CORRIDOR_KM,
): Map<string, string[]> {
  const result = new Map<string, string[]>(riders.map((r) => [r.id, []]))
  if (!riders.length) return result
  const pathRiders = riders.filter((r) => r.path && r.path.length > 0)
  const sweepRiders = riders.filter((r) => !(r.path && r.path.length > 0))
  const nearest = (stop: PlanStop) => {
    let best: { id: string; km: number } | null = null
    for (const rider of pathRiders) {
      const km = distanceToPathKm(stop.point, rider.path!)
      if (!best || km < best.km) best = { id: rider.id, km }
    }
    return best
  }
  const swept: PlanStop[] = []
  for (const stop of stops) {
    const near = nearest(stop)
    if (near && (near.km <= corridorKm || sweepRiders.length === 0)) {
      result.get(near.id)!.push(stop.id)
    } else swept.push(stop)
  }
  // Without a sweep rider, `swept` is empty by construction.
  const ordered = [...swept].sort(
    (a, b) =>
      angleAround(warehouse, a.point) - angleAround(warehouse, b.point) ||
      a.id.localeCompare(b.id),
  )
  const base = Math.floor(ordered.length / sweepRiders.length || 0)
  const extra = sweepRiders.length ? ordered.length % sweepRiders.length : 0
  let cursor = 0
  sweepRiders.forEach((rider, i) => {
    const size = base + (i < extra ? 1 : 0)
    result
      .get(rider.id)!
      .push(...ordered.slice(cursor, cursor + size).map((s) => s.id))
    cursor += size
  })
  return result
}
