/** Pure helpers of the live rider markers: age, staleness, heading, initials. */

export const staleAfterMinutes = 10

/** Minimum movement (meters) between two fixes to trust a heading. */
const minHeadingMeters = 15

export type Fix = { latitude: number; longitude: number; recordedAt: Date }

/** Whole minutes since the fix (never negative). */
export const ageMinutes = (recordedAt: Date, now: Date) =>
  Math.max(0, Math.floor((now.getTime() - recordedAt.getTime()) / 60_000))

export const isStale = (recordedAt: Date, now: Date) =>
  ageMinutes(recordedAt, now) > staleAfterMinutes

/** «hace 2 min», «hace 1 h 5 min», «ahora» under a minute. */
export function ageLabel(recordedAt: Date, now: Date) {
  const minutes = ageMinutes(recordedAt, now)
  if (minutes < 1) return 'ahora'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours >= 24) return `hace ${Math.floor(hours / 24)} d`
  return rest ? `hace ${hours} h ${rest} min` : `hace ${hours} h`
}

/** Two letters: first letters of the first two words, or the first two of one. */
export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  const letters =
    words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)
  return letters.toUpperCase()
}

const toRad = (degrees: number) => (degrees * Math.PI) / 180

/** Distance in meters (haversine). */
export function distanceMeters(a: Fix, b: Fix) {
  const dLat = toRad(b.latitude - a.latitude)
  const dLng = toRad(b.longitude - a.longitude)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) *
      Math.cos(toRad(b.latitude)) *
      Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Compass bearing in degrees (0 = north, clockwise) from one fix to another. */
export function bearing(from: Fix, to: Fix) {
  const dLng = toRad(to.longitude - from.longitude)
  const lat1 = toRad(from.latitude)
  const lat2 = toRad(to.latitude)
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  return ((((Math.atan2(y, x) * 180) / Math.PI) % 360) + 360) % 360
}

/**
 * Heading of the latest fix from the newest earlier fix that is far enough
 * away (GPS jitter at a standstill gives no direction). Null when unknown.
 */
export function headingFrom(
  latest: Fix,
  earlier: ReadonlyArray<Fix>,
): number | null {
  const previous = [...earlier]
    .filter((fix) => fix.recordedAt < latest.recordedAt)
    .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())
    .find((fix) => distanceMeters(fix, latest) >= minHeadingMeters)
  return previous ? Math.round(bearing(previous, latest)) : null
}
