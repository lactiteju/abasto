/** Pure view helpers of the live Mapa tab: last signal per run and rider markers. */
import { ageLabel, initials, isStale } from '#/modules/riders/lib/live-position'
import type { RiderMarker } from '#/modules/routes/lib/rider-marker'

type Position = {
  riderId: string
  latitude: number
  longitude: number
  recordedAt: Date
  heading: number | null
}

type RunLike = { id: string; riderId: string; riderName: string; color: string }

export type RunSignal = {
  /** «hace 2 min» or «Sin señal». */
  label: string
  /** The last fix is older than 10 minutes. */
  stale: boolean
  position: Position | null
}

export function runSignal(
  riderId: string,
  positions: ReadonlyArray<Position>,
  now: Date,
): RunSignal {
  const position = positions.find((p) => p.riderId === riderId) ?? null
  if (!position) return { label: 'Sin señal', stale: false, position: null }
  return {
    label: ageLabel(position.recordedAt, now),
    stale: isStale(position.recordedAt, now),
    position,
  }
}

/** Car markers for the runs whose rider has a fix; none for «Sin señal». */
export function riderMarkers(
  runs: ReadonlyArray<RunLike>,
  positions: ReadonlyArray<Position>,
  now: Date,
): RiderMarker[] {
  return runs.flatMap((run) => {
    const signal = runSignal(run.riderId, positions, now)
    if (!signal.position) return []
    return [
      {
        id: run.riderId,
        latitude: signal.position.latitude,
        longitude: signal.position.longitude,
        initials: initials(run.riderName),
        color: run.color,
        heading: signal.position.heading,
        stale: signal.stale,
        age: signal.label,
        label: `${run.riderName}, ${signal.label}${signal.stale ? ' (sin señal reciente)' : ''}`,
      },
    ]
  })
}
