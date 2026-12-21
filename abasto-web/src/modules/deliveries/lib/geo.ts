const EARTH_RADIUS_KM = 6371.0088

export type Coordinates = { latitude: number; longitude: number }

const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Straight-line (haversine) distance between two points, in km rounded to 2 decimals. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = radians(b.latitude - a.latitude)
  const dLon = radians(b.longitude - a.longitude)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(dLon / 2) ** 2
  const km = 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
  return Math.round(km * 100) / 100
}

export type Ring = { maxKm: number; feeCents: number }

/** The fee of the smallest ring that reaches `km`, or null beyond the last ring. */
export function feeForDistance(
  rings: ReadonlyArray<Ring>,
  km: number,
): number | null {
  const ring = [...rings]
    .sort((a, b) => a.maxKm - b.maxKm)
    .find((candidate) => km <= candidate.maxKm)
  return ring ? ring.feeCents : null
}

export const isLatitude = (value: number) =>
  Number.isFinite(value) && value >= -90 && value <= 90
export const isLongitude = (value: number) =>
  Number.isFinite(value) && value >= -180 && value <= 180
